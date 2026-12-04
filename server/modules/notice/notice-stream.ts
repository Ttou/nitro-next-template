/**
 * 通知公告变更信号
 *
 * 走 Redis 发布订阅把变更广播到所有实例，但**全进程只保留一条订阅连接**：
 * 之前每个 SSE 连接各自 duplicate 一条 Redis 连接，在线人数直接等于 Redis 连接数；
 * 现在由一条订阅连接收消息，再通过进程内 EventEmitter 扇出给本进程的所有 SSE 订阅者。
 */
import type { Redis } from 'ioredis'
import { EventEmitter } from 'node:events'
import { getConfig } from '~server/infra/providers/config'
import { getRedisClient } from '~server/infra/providers/redis'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('notice-stream')

export type NoticeStreamEventType = 'created' | 'updated' | 'removed'

/** 频道名带 appName：多套部署共用同一个 Redis 时不会互相串流 */
function noticeChannel() {
  return `${getConfig().appName}:notice:stream`
}

/** SSE 连接数即监听者数量，不设上限 */
const emitter = new EventEmitter()
emitter.setMaxListeners(0)

let subscriber: Redis | undefined
let pending: Promise<void> | undefined

/** 惰性建立唯一的订阅连接；并发首次调用共用同一个 Promise */
async function ensureSubscriber() {
  if (subscriber) {
    return
  }

  pending ??= (async () => {
    const client = getRedisClient().duplicate()
    client.on('error', error => logger.error(error, '通知公告订阅连接异常'))
    client.on('message', (channel, message) => {
      if (channel === noticeChannel()) {
        emitter.emit('change', message)
      }
    })

    await client.subscribe(noticeChannel())
    subscriber = client
    logger.info('已建立共享订阅连接')
  })().finally(() => {
    pending = undefined
  })

  await pending
}

/** 订阅变更信号，返回取消订阅函数；SSE 连接关闭时必须调用 */
export async function subscribeNoticeChange(listener: (message: string) => void) {
  await ensureSubscriber()
  emitter.on('change', listener)

  return () => {
    emitter.off('change', listener)
  }
}

/** 广播通知公告变更信号；推送失败仅记录日志，不影响业务写入 */
export async function publishNoticeChange(type: NoticeStreamEventType) {
  try {
    await getRedisClient().publish(noticeChannel(), JSON.stringify({ type }))
  }
  catch (error) {
    logger.warn(error, '通知公告变更事件推送失败')
  }
}
