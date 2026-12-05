import type { H3Event } from 'nitro/h3'
import { assertBodySize, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { LoggerService } from '~server/container/infra/logger'
import { CacheService } from '~server/container/modules/system/cache'
import { getClientIp } from '~server/lib/client-ip'

/** 单次上报体积上限：OTLP JSON 批量上报远小于此，超出直接拒绝 */
const MAX_BODY_BYTES = 2 * 1024 * 1024

/** 同 IP 计数窗口（秒） */
const WINDOW_SECONDS = 60

/** 同 IP 每分钟上报次数上限 */
const MAX_REQUESTS_PER_WINDOW = 120

/** 同 IP 每日上报次数上限：只有分钟级限额时，持续低速请求仍可长期放大存储成本 */
const MAX_REQUESTS_PER_DAY = 5_000

/** 每日计数窗口（秒） */
const DAY_SECONDS = 24 * 60 * 60

/**
 * 遥测上报守卫：体积上限 + 按 IP 限流
 *
 * `/api/telemetry/` 整段免登录，不设上限等于把公开接口暴露成内存与连接耗尽点。
 * 计数走独立命名空间，不会出现在缓存监控页，也不会被「清空缓存」误删。
 * Redis 不可用时只保留体积上限：限流是防滥用手段，不应让遥测链路反过来影响主流程。
 */
export default async function telemetryGuard(event: H3Event, next: () => unknown) {
  if (!event.url.pathname.startsWith('/api/telemetry/')) {
    return next()
  }

  assertBodySize(event, MAX_BODY_BYTES)

  try {
    const cache = resolve(CacheService)
    const ip = getClientIp(event)
    const requests = await cache.incr(`req:${ip}`, WINDOW_SECONDS, { namespace: 'telemetry' })

    if (requests > MAX_REQUESTS_PER_WINDOW) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }

    const daily = await cache.incr(`req:day:${ip}`, DAY_SECONDS, { namespace: 'telemetry' })

    if (daily > MAX_REQUESTS_PER_DAY) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }
  }
  catch (error) {
    if (error instanceof HTTPError) {
      throw error
    }

    resolve(LoggerService).for('telemetry-guard').warn({ err: error }, '遥测限流不可用，本次仅做体积校验')
  }

  return next()
}
