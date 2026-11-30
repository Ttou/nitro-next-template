import type { MessageEvent, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { Redis } from 'ioredis'
import type { Observable } from 'rxjs'
import { InjectRedis } from '@nestjs-modules/ioredis'
import { Injectable, Logger } from '@nestjs/common'
import { interval, map, merge, Subject } from 'rxjs'

/** 通知公告变更类型，仅作为刷新信号 */
export type NoticeStreamEventType = 'created' | 'updated' | 'removed'

export interface NoticeStreamEvent {
  type: NoticeStreamEventType
}

const NOTICE_STREAM_CHANNEL = 'nitro_template:notice:stream'

/** SSE 心跳间隔，避免代理或负载均衡断开空闲连接 */
const HEARTBEAT_INTERVAL = 25_000

@Injectable()
export class NoticeStreamService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NoticeStreamService.name)
  private readonly subject = new Subject<MessageEvent>()
  private subscriber?: Redis

  constructor(
    @InjectRedis() private redis: Redis,
  ) {}

  async onModuleInit() {
    this.subscriber = this.redis.duplicate()
    this.subscriber.on('error', error => this.logger.error(error))

    await this.subscriber.subscribe(NOTICE_STREAM_CHANNEL)
    this.subscriber.on('message', (_channel, message) => {
      try {
        this.subject.next({
          data: JSON.parse(message) as NoticeStreamEvent,
        })
      }
      catch {
        // 非法消息直接忽略
      }
    })
  }

  async onModuleDestroy() {
    this.subject.complete()
    await this.subscriber?.quit()
  }

  stream(): Observable<MessageEvent> {
    return merge(
      this.subject.asObservable(),
      interval(HEARTBEAT_INTERVAL).pipe(map(() => ({ comment: 'keep-alive' }))),
    )
  }

  async publish(type: NoticeStreamEventType) {
    try {
      await this.redis.publish(NOTICE_STREAM_CHANNEL, JSON.stringify({ type } satisfies NoticeStreamEvent))
    }
    catch (error) {
      // 推送失败不影响通知公告本身的写入
      this.logger.warn(`通知公告变更事件推送失败：${error}`)
    }
  }
}
