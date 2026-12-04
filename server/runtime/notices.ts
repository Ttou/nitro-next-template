import { and, count, eq, notInArray } from 'drizzle-orm'
import { sysNotice, sysNoticeRead } from '~db/schema'
import { db } from '~server/compat/db'
import { NoticeStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 已发布公告的公共过滤条件 */
export function publishedNoticeWhere() {
  return and(
    eq(sysNotice.status, NoticeStatusEnum.NORMAL),
    eq(sysNotice.isDelete, YesOrNoEnum.NO),
  )
}

/** 当前用户已读的公告 ID 集合 */
export async function getReadNoticeIds(userId: string) {
  const records = await db
    .select({ noticeId: sysNoticeRead.noticeId })
    .from(sysNoticeRead)
    .where(eq(sysNoticeRead.userId, userId))

  return new Set(records.map(record => record.noticeId))
}

/** 未读公告数：已发布公告中排除当前用户已读记录 */
export async function countUnreadNotices(userId: string, readIds?: Set<string>) {
  const ids = readIds ?? await getReadNoticeIds(userId)

  const [row] = await db
    .select({
      value: count(),
    })
    .from(sysNotice)
    .where(and(
      publishedNoticeWhere(),
      ids.size > 0
        ? notInArray(sysNotice.id, [...ids])
        : undefined,
    ))

  return row?.value ?? 0
}
