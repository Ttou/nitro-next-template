import { Redis } from 'ioredis'
import { getConfig } from './config'

const { redis } = getConfig()

/** h3 侧 ioredis 单例：令牌存储、缓存与队列共用同一连接配置 */
export const redisClient = new Redis({
  host: redis.host,
  port: redis.port,
  db: redis.db,
  password: redis.password,
})
