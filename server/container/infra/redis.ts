import type { AppConfigService } from './config'
import { Redis } from 'ioredis'
import { Component } from '~server/container/component'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('redis')

/** ioredis 单例：令牌存储、缓存与队列共用同一连接配置 */
export class RedisClient extends Component<{ config: AppConfigService }> {
  static override readonly key = 'redis'
  static override readonly order = 20

  #client!: Redis

  /** 断线重试期间只提示一次，避免重连日志刷屏 */
  #connectionErrorLogged = false

  override async asyncInit(signal?: AbortSignal): Promise<void> {
    const { redis } = this.deps.config.value
    const client = new Redis({
      host: redis.host,
      port: redis.port,
      db: redis.db,
      password: redis.password,
    })

    client.on('error', (error: Error) => {
      if (this.#connectionErrorLogged) {
        return
      }
      this.#connectionErrorLogged = true
      logger.warn({ err: error }, '连接异常，正在自动重试')
    })

    client.on('ready', () => {
      this.#connectionErrorLogged = false
    })

    // 初始化超时被中止时立即断开，避免重连逻辑在回滚释放之后才连上
    signal?.addEventListener('abort', () => {
      void client.quit()
    }, { once: true })

    this.#client = client
  }

  get client(): Redis {
    return this.#client
  }

  override async probe(): Promise<string> {
    return this.#client.ping()
  }

  override async dispose(): Promise<void> {
    // 初始化未完成（回滚场景）时没有连接可关
    await this.#client?.quit()
  }
}
