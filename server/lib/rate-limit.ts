import { HTTPError } from 'nitro/h3'
import { resolve } from '~server/container'
import { CacheService } from '~server/core/cache'
import { ErrorEnum } from '~server/core/constants/enums'

/** 限流计数命名空间：不出现在缓存监控页，也不会被「清空缓存」误删 */
const RATE_LIMIT_NAMESPACE = 'ratelimit'

interface IRateLimitOptions {
  /** 计数键，必须带上限流维度（如用户 ID） */
  key: string
  /** 窗口内允许的最大次数 */
  limit: number
  /** 计数窗口（秒），窗口内自增不续期，到点自然归零 */
  windowSeconds: number
  /** 计数命名空间，默认 `ratelimit`；登录等场景可复用自己的命名空间 */
  namespace?: string
}

/**
 * 固定窗口限流：窗口内超过 `limit` 次即抛 429。
 *
 * 用于会创建存储侧资源或写缓存的接口（如上传初始化、签发预签名地址），
 * 避免单个账号通过高频调用耗尽对象存储与 Redis 资源。
 */
export async function assertRateLimit({
  key,
  limit,
  windowSeconds,
  namespace = RATE_LIMIT_NAMESPACE,
}: IRateLimitOptions): Promise<void> {
  const count = await resolve(CacheService).incr(key, windowSeconds, { namespace })

  if (count > limit) {
    throw new HTTPError({
      status: 429,
      message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
    })
  }
}
