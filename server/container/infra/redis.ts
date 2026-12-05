import type { AppConfigService } from './config'
import { Redis } from 'ioredis'
import { Component } from '~server/container/component'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('redis')

/** 给启动自检加预算：ioredis 失败后会无限重试，没有上限就会拖到容器级 30s 超时 */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}超时（${timeoutMs}ms）`)), timeoutMs)
  })

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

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
      // 单次建连超时；运行期断线仍由 retryStrategy 持续重连
      connectTimeout: redis.connectTimeout,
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

    // 启动自检：ioredis 默认惰性建连，ping 一次才能暴露地址 / 密码错误；
    // 预算内没连上就断开重试，让启动快速失败并回滚，而不是卡在重连里
    try {
      await withTimeout(client.ping(), redis.connectTimeout, 'Redis 连接')
    }
    catch (error) {
      client.disconnect()
      throw error
    }
  }

  get client(): Redis {
    return this.#client
  }

  override async dispose(): Promise<void> {
    // 初始化未完成（回滚场景）或自检已断开时没有连接可关
    if (!this.#client || this.#client.status === 'end') {
      return
    }

    await this.#client.quit().catch(() => this.#client?.disconnect())
  }
}
