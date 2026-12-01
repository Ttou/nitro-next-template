import type { Redis } from 'ioredis'

/**
 * ioredis 客户端类型别名，便于注入时与其他 Redis 类型区分
 */
export interface RedisClient extends Redis {}
