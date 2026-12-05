import { defineHandler, EventStream } from 'nitro/h3'
import { resolve } from '~server/container'
import { NoticeStreamService } from '~server/container/modules/notice/notice-stream'

/** SSE 心跳间隔，避免代理或负载均衡断开空闲连接 */
const HEARTBEAT_INTERVAL = 25_000

/**
 * 订阅通知公告变更事件流
 *
 * 变更信号由 runtime 里的共享订阅连接收下来再扇出，本连接只注册监听；
 * 心跳维持连接，断开时注销监听并清理定时器。
 */
export default defineHandler({
  async handler(event) {
    const stream = new EventStream(event)

    const unsubscribe = await resolve(NoticeStreamService).subscribe((message) => {
      void stream.push({ data: message }).catch(() => {})
    })

    const heartbeat = setInterval(() => {
      void stream.pushComment('keep-alive').catch(() => {})
    }, HEARTBEAT_INTERVAL)

    stream.onClosed(() => {
      clearInterval(heartbeat)
      unsubscribe()
    })

    return stream
  },
})
