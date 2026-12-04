import { count, desc } from 'drizzle-orm'
import { defineHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { requireLogin } from '~server/modules/auth/guards'
import { countUnreadNotices, getReadNoticeIds, publishedNoticeWhere } from '~server/modules/notice/notices'
import { openAPIResponses } from '~server/openapi/schema'
import { currentUserFindNoticesResSchema } from '~shared/dtos'

/** 头部通知角标与最近公告列表 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUser_findNotices',
      tags: ['CurrentUser'],
      summary: '获取当前用户通知公告',
      responses: openAPIResponses(currentUserFindNoticesResSchema()),
    },
  },
  async handler() {
    const userId = requireCurrentUser().id
    const published = publishedNoticeWhere()

    const [notices, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysNotice)
        .where(published)
        .orderBy(desc(sysNotice.createdAt))
        .limit(10),
      db
        .select({
          value: count(),
        })
        .from(sysNotice)
        .where(published),
    ])
    const readIds = await getReadNoticeIds(userId)

    return {
      total: totalRow?.value ?? 0,
      unreadTotal: await countUnreadNotices(userId, readIds),
      data: notices.map(notice => ({
        ...notice,
        isRead: readIds.has(notice.id),
      })),
    }
  },
})
