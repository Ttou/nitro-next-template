import { logger } from '~server/compat/logger'
import { redisClient } from '~server/compat/redis'

/** 与 Nest 侧 NoticeStreamService 共用的 Redis 频道 */
const NOTICE_STREAM_CHANNEL = 'nitro_template:notice:stream'

export type NoticeStreamEventType = 'created' | 'updated' | 'removed'

/** 广播通知公告变更信号；推送失败仅记录日志，不影响业务写入 */
export async function publishNoticeChange(type: NoticeStreamEventType) {
  try {
    await redisClient.publish(NOTICE_STREAM_CHANNEL, JSON.stringify({ type }))
  }
  catch (error) {
    logger.warn(error, '通知公告变更事件推送失败')
  }
}
