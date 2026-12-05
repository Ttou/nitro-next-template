import type { Database } from '~server/container/infra/db'
import { and, count, eq, inArray, notExists } from 'drizzle-orm'
import { sysNotice, sysNoticeRead } from '~db/schema'
import { Component } from '~server/container/component'
import { NoticeStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 通知公告查询：已发布过滤、已读状态与未读计数 */
export class NoticeService extends Component<{ db: Database }> {
  static override readonly key = 'notice'
  static override readonly order = 240

  /** 已发布公告的公共过滤条件 */
  publishedWhere() {
    return and(
      eq(sysNotice.status, NoticeStatusEnum.NORMAL),
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    )
  }

  /**
   * 指定公告中当前用户已读的 ID 集合，用于标记列表行的 isRead
   *
   * 只按传入的公告 ID 查：已读记录会随使用时间无限增长，全量加载迟早会拖垮每个列表请求。
   */
  async getReadIds(userId: string, noticeIds: string[]) {
    if (noticeIds.length === 0) {
      return new Set<string>()
    }

    const records = await this.deps.db.client
      .select({ noticeId: sysNoticeRead.noticeId })
      .from(sysNoticeRead)
      .where(and(
        eq(sysNoticeRead.userId, userId),
        inArray(sysNoticeRead.noticeId, noticeIds),
      ))

    return new Set(records.map(record => record.noticeId))
  }

  /** 当前用户已读记录的关联子查询：与外层 sysNotice.id 关联，供 EXISTS / NOT EXISTS 使用 */
  readSubquery(userId: string) {
    return this.deps.db.client
      .select({ noticeId: sysNoticeRead.noticeId })
      .from(sysNoticeRead)
      .where(and(
        eq(sysNoticeRead.userId, userId),
        eq(sysNoticeRead.noticeId, sysNotice.id),
      ))
  }

  /** 未读公告数：已发布公告中排除当前用户已读记录 */
  async countUnread(userId: string) {
    const [row] = await this.deps.db.client
      .select({
        value: count(),
      })
      .from(sysNotice)
      .where(and(
        this.publishedWhere(),
        notExists(this.readSubquery(userId)),
      ))

    return row?.value ?? 0
  }
}
