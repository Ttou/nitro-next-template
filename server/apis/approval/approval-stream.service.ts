import type { MessageEvent, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { Redis } from 'ioredis'
import type { Observable } from 'rxjs'
import { Injectable, Logger } from '@nestjs/common'
import { filter, interval, map, merge, Subject } from 'rxjs'
import { InjectRedis } from '~nestjs-modules/redis'

/** 待办变更信号：只带受影响的用户，客户端收到后自行重新拉取数量 */
interface ApprovalTodoEvent {
  userIds: string[]
}

/** Redis 发布订阅频道名，多实例部署时各节点共享同一变更信号 */
const APPROVAL_STREAM_CHANNEL = 'nitro_template:approval:todo'

/** SSE 心跳间隔，避免代理或负载均衡断开空闲连接 */
const HEARTBEAT_INTERVAL = 25_000

/**
 * 审批待办变更推送。
 *
 * 只推「谁需要刷新」这一个事实，不推待办内容：客户端据此重新调 `todo/count`，
 * 多端与多实例天然一致；推送失败只记日志，不影响审批本身的写入。
 */
@Injectable()
export class ApprovalStreamService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ApprovalStreamService.name)
  private readonly subject = new Subject<ApprovalTodoEvent>()
  private subscriber?: Redis

  constructor(
    @InjectRedis() private readonly redis: Redis,
  ) {}

  /** 用独立副本连接订阅，避免占用主 Redis 客户端 */
  async onModuleInit() {
    this.subscriber = this.redis.duplicate()
    this.subscriber.on('error', error => this.logger.error(error))

    await this.subscriber.subscribe(APPROVAL_STREAM_CHANNEL)
    this.subscriber.on('message', (_channel, message) => {
      try {
        const event = JSON.parse(message) as ApprovalTodoEvent

        if (Array.isArray(event.userIds) && event.userIds.length > 0) {
          this.subject.next(event)
        }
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

  /** 指定用户的待办变更流，附带定时心跳以维持长连接 */
  streamFor(userId: string): Observable<MessageEvent> {
    return merge(
      this.subject.asObservable().pipe(
        filter(event => event.userIds.includes(userId)),
        map((): MessageEvent => ({
          data: { type: 'todo' },
        })),
      ),
      interval(HEARTBEAT_INTERVAL).pipe(map(() => ({ comment: 'keep-alive' }))),
    )
  }

  /** 广播待办变更；失败仅记录日志，不影响业务写入 */
  async publishTodoChanged(userIds: string[]) {
    const unique = [
      ...new Set(userIds.filter(Boolean)),
    ]

    if (unique.length === 0) {
      return
    }

    try {
      await this.redis.publish(APPROVAL_STREAM_CHANNEL, JSON.stringify({ userIds: unique } satisfies ApprovalTodoEvent))
    }
    catch (error) {
      this.logger.warn(`审批待办变更推送失败：${String(error)}`)
    }
  }
}
