import type { AppConfigService } from './config'
import { Redis } from 'ioredis'
import { resolve } from '~server/container'
import { Component } from '~server/container/component'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('redis')

/** 断线重试期间只提示一次，避免重连日志刷屏 */
let connectionErrorLogged = false

/** ioredis 单例：令牌存储、缓存与队列共用同一连接配置 */
export class RedisClient extends Component<{ config: AppConfigService }> {
  static override readonly key = 'redis'
  static override readonly order = 20

  #client!: Redis

  override async asyncInit(): Promise<void> {
    const { redis } = this.deps.config.value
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

    this.#client = client
  }

  get client(): Redis {
    return this.#client
  }

  override async probe(): Promise<string> {
    return this.#client.ping()
  }

  override async dispose(): Promise<void> {
    await this.#client.quit()
  }
}

/** @deprecated 使用 `resolve(RedisClient).client` */
export function getRedisClient(): Redis {
  return resolve(RedisClient).client
}
