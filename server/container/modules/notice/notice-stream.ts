/**
 * 通知公告变更信号
 *
 * 走 Redis 发布订阅把变更广播到所有实例，但**全进程只保留一条订阅连接**：
 * 之前每个 SSE 连接各自 duplicate 一条 Redis 连接，在线人数直接等于 Redis 连接数；
 * 现在由一条订阅连接收消息，再通过进程内 EventEmitter 扇出给本进程的所有 SSE 订阅者。
 *
 * 订阅连接由容器托管，进程关闭时在 `dispose` 里释放，避免连接泄漏。
 */
import type { Redis } from 'ioredis'
import type { AppConfigService } from '~server/container/infra/config'
import type { RedisClient } from '~server/container/infra/redis'
import { EventEmitter } from 'node:events'
import { HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { Component } from '~server/container/component'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('notice-stream')

export type NoticeStreamEventType = 'created' | 'updated' | 'removed'

/** 单进程允许的并发 SSE 连接上限：每个连接占一条 socket 与一个事件监听器 */
const MAX_CONNECTIONS = 500

/** 通知公告变更信号：单条订阅连接 + 进程内扇出 */
export class NoticeStreamService extends Component<{
  config: AppConfigService
  redis: RedisClient
}> {
  static override readonly key = 'noticeStream'
  static override readonly order = 250

  /** SSE 连接数即监听者数量，设上限避免单个账号耗尽 socket 与内存 */
  #emitter = new EventEmitter()
  #active = 0
  #subscriber: Redis | undefined
  #pending: Promise<void> | undefined

  constructor(deps: { config: AppConfigService, redis: RedisClient }) {
    super(deps)
    this.#emitter.setMaxListeners(0)
  }

  /** 频道名带 appName：多套部署共用同一个 Redis 时不会互相串流 */
  #channel(): string {
    return `${this.deps.config.value.appName}:notice:stream`
  }

  /** 惰性建立唯一的订阅连接；并发首次调用共用同一个 Promise */
  async #ensureSubscriber(): Promise<void> {
    if (this.#subscriber) {
      return
    }

    this.#pending ??= (async () => {
      const client = this.deps.redis.client.duplicate()
      client.on('error', error => logger.error(error, '通知公告订阅连接异常'))
      client.on('message', (channel, message) => {
        if (channel === this.#channel()) {
          this.#emitter.emit('change', message)
        }
      })

      await client.subscribe(this.#channel())
      this.#subscriber = client
      logger.info('已建立共享订阅连接')
    })().finally(() => {
      this.#pending = undefined
    })

    await this.#pending
  }

  /** 订阅变更信号，返回取消订阅函数；SSE 连接关闭时必须调用 */
  async subscribe(listener: (message: string) => void): Promise<() => void> {
    if (this.#active >= MAX_CONNECTIONS) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }

    await this.#ensureSubscriber()
    this.#active++
    this.#emitter.on('change', listener)

    let released = false

    return () => {
      if (released) {
        return
      }

      released = true
      this.#active--
      this.#emitter.off('change', listener)
    }
  }

  /** 广播通知公告变更信号；推送失败仅记录日志，不影响业务写入 */
  async publish(type: NoticeStreamEventType): Promise<void> {
    try {
      await this.deps.redis.client.publish(this.#channel(), JSON.stringify({ type }))
    }
    catch (error) {
      logger.warn(error, '通知公告变更事件推送失败')
    }
  }

  /** 关闭共享订阅连接；进程退出时由容器逆序释放 */
  override async dispose(): Promise<void> {
    const subscriber = this.#subscriber
    this.#subscriber = undefined

    if (subscriber) {
      await subscriber.quit().catch(error => logger.warn(error, '通知公告订阅连接关闭失败'))
    }

    this.#emitter.removeAllListeners()
  }
}
