import type { InfraProvider } from '~server/lib/provider-registry'
import type { AppConfig } from './config'
import { Redis } from 'ioredis'
import { createLogger } from '~server/lib/logger'
import { resolveInfra } from '~server/lib/provider-registry'

const logger = createLogger('redis')

/** 断线重试期间只提示一次，避免重连日志刷屏 */
let connectionErrorLogged = false

/** h3 侧 ioredis 单例：令牌存储、缓存与队列共用同一连接配置 */
export const redisProvider: InfraProvider<Redis, { config: AppConfig }> = {
  key: 'redis',
  name: 'Redis',
  order: 20,
  create({ config }) {
    const { redis } = config
    const client = new Redis({
      host: redis.host,
      port: redis.port,
      db: redis.db,
      password: redis.password,
    })

    client.on('error', (error: Error) => {
      if (connectionErrorLogged) {
        return
      }
      connectionErrorLogged = true
      logger.warn({ err: error }, '连接异常，正在自动重试')
    })

    client.on('ready', () => {
      connectionErrorLogged = false
    })

    return client
  },
  probe: client => client.ping(),
  dispose: async (client) => {
    await client.quit()
  },
}

export function getRedisClient(): Redis {
  return resolveInfra(redisProvider)
}
