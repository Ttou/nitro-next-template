import { Inject } from '@nestjs/common'

/** 应用统一 Redis 连接的注入令牌 */
export const REDIS_CLIENT = Symbol('REDIS_CLIENT')

/**
 * 注入应用统一的 Redis 连接
 *
 * 用法：`constructor(@InjectRedis() private readonly redis: Redis) {}`
 */
export function InjectRedis() {
  return Inject(REDIS_CLIENT)
}
