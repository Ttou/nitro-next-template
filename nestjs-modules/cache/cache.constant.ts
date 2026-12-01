import type { CacheModuleOptions } from './cache.interface'

/**
 * 缓存模块的注入 token 与默认配置。
 */

/** 注入 Redis 客户端的 DI token，由模块把外部传入的 redisToken 别名到这里 */
export const CACHE_REDIS = Symbol('CACHE_REDIS')

/** 默认键前缀与过期时间，1h 适用于大多数读多写少的数据 */
export const defaultOptions: CacheModuleOptions = {
  keyPrefix: 'cache',
  expire: '1h',
}
