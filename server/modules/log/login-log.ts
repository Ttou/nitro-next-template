import type { Middleware } from 'nitro/h3'
import type { LoginLogQueueData } from '~server/constants'
import { resolve } from '~server/container'
import { Queues } from '~server/container/infra/queues'
import { getClientIp } from '~server/lib/client-ip'
import { resolveErrorStatus } from '~server/lib/http-status'
import { logger } from '~server/lib/logger'

/**
 * 登录日志中间件：记录 IP、账号、UA 与结果后异步入队，不阻塞登录响应。
 * 请求体在 defineValidatedHandler 校验前先用 clone 读取，避免消耗原始流。
 */
export function loginLog(): Middleware {
  return async (event, next) => {
    const operateTime = new Date()
    const base: Omit<LoginLogQueueData, 'status' | 'errorMsg' | 'costTime'> = {
      ip: getClientIp(event),
      userName: '',
      userAgent: event.req.headers.get('user-agent') ?? '',
      operateTime,
    }

    try {
      const body = await event.req.clone().json() as { userName?: string }
      base.userName = body.userName ?? ''
    }
    catch {
      // 请求体非法时留给校验层报错，日志里账号留空
    }

    const enqueue = (data: Pick<LoginLogQueueData, 'status' | 'errorMsg'>) => {
      resolve(Queues).loginLog.add('login-log', {
        ...base,
        ...data,
        costTime: Date.now() - operateTime.getTime(),
      }).catch(error => logger.error(error))
    }

    try {
      const result = await next()
      enqueue({ status: 200 })
      return result
    }
    catch (error) {
      enqueue({
        status: resolveErrorStatus(error),
        errorMsg: error instanceof Error
          ? error.message
          : String(error),
      })
      throw error
    }
  }
}
