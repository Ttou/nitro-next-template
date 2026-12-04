import type { Redis } from 'ioredis'
import { createEventStream, defineHandler } from 'nitro/h3'
import { logger } from '~server/compat/logger'
import { redisClient } from '~server/compat/redis'
import { requireLogin } from '~server/runtime/guards'

/** 与 Nest 侧 NoticeStreamService 共用的 Redis 频道 */
const NOTICE_STREAM_CHANNEL = 'nitro_template:notice:stream'

/** SSE 心跳间隔，避免代理或负载均衡断开空闲连接 */
const HEARTBEAT_INTERVAL = 25_000

/**
 * 订阅通知公告变更事件流
 *
 * 通过 Redis 订阅转发变更信号；心跳维持连接，断开时释放订阅副本。
 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  async handler(event) {
    const stream = createEventStream(event)
    const subscriber: Redis = redisClient.duplicate()
    subscriber.on('error', error => logger.error(error))
    await subscriber.subscribe(NOTICE_STREAM_CHANNEL)
    subscriber.on('message', (_channel, message) => {
      try {
        void stream.push({ data: message })
      }
      catch {
        // 连接已关闭时忽略推送
      }
    })

    const heartbeat = setInterval(() => {
      void stream.pushComment('keep-alive').catch(() => {})
    }, HEARTBEAT_INTERVAL)

    stream.onClosed(() => {
      clearInterval(heartbeat)
      void subscriber.quit()
    })

    return stream
  },
})
