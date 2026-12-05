import { and, count, eq, notExists } from 'drizzle-orm'
import { sysNotice, sysNoticeRead } from '~db/schema'
import { getDb } from '~server/container/infra/db'
import { NoticeStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 已发布公告的公共过滤条件 */
export function publishedNoticeWhere() {
  return and(
    eq(sysNotice.status, NoticeStatusEnum.NORMAL),
    eq(sysNotice.isDelete, YesOrNoEnum.NO),
  )
}

/** 当前用户已读的公告 ID 集合，用于标记列表行的 isRead */
export async function getReadNoticeIds(userId: string) {
  const records = await getDb()
    .select({ noticeId: sysNoticeRead.noticeId })
    .from(sysNoticeRead)
    .where(eq(sysNoticeRead.userId, userId))

  return new Set(records.map(record => record.noticeId))
}

/** 当前用户已读记录的关联子查询：与外层 sysNotice.id 关联，供 EXISTS / NOT EXISTS 使用 */
export function readNoticeSubquery(userId: string) {
  return getDb()
    .select({ noticeId: sysNoticeRead.noticeId })
    .from(sysNoticeRead)
    .where(and(
      eq(sysNoticeRead.userId, userId),
      eq(sysNoticeRead.noticeId, sysNotice.id),
    ))
}

/** 未读公告数：已发布公告中排除当前用户已读记录 */
export async function countUnreadNotices(userId: string) {
  const [row] = await getDb()
    .select({
      value: count(),
    })
    .from(sysNotice)
    .where(and(
      publishedNoticeWhere(),
      notExists(readNoticeSubquery(userId)),
    ))

  return row?.value ?? 0
}
