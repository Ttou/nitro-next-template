import type { EventStream } from 'nitro/h3'

/** 启动 SSE 心跳，返回停止函数；连接关闭时必须调用 */
export function startHeartbeat(stream: EventStream, intervalMs: number): () => void {
  const timer = setInterval(() => {
    void stream.pushComment('keep-alive').catch(() => {})
  }, intervalMs)

  return () => clearInterval(timer)
}
