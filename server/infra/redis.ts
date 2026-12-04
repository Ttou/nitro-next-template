import { Redis } from 'ioredis'
import { getConfig } from './config'
import { createLogger } from './logger'

const { redis } = getConfig()
const logger = createLogger('redis')

/** h3 侧 ioredis 单例：令牌存储、缓存与队列共用同一连接配置 */
export const redisClient = new Redis({
  host: redis.host,
  port: redis.port,
  db: redis.db,
  password: redis.password,
})

/** 断线重试期间只提示一次，避免重连日志刷屏 */
let connectionErrorLogged = false

redisClient.on('error', (error: Error) => {
  if (connectionErrorLogged) {
    return
  }
  connectionErrorLogged = true
  logger.warn({ err: error }, '连接异常，正在自动重试')
})

redisClient.on('ready', () => {
  connectionErrorLogged = false
})
