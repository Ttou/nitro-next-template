import { count, desc } from 'drizzle-orm'
import { defineHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { NoticeService } from '~server/container/modules/notice/notices'
import { openAPIResponses } from '~server/lib/openapi'
import { currentUserFindNoticesResSchema } from '~shared/dtos'

/** 头部通知角标与最近公告列表 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'CurrentUser_findNotices',
      tags: ['CurrentUser'],
      summary: '获取当前用户通知公告',
      responses: openAPIResponses(currentUserFindNoticesResSchema()),
    },
  },
  async handler() {
    const userId = resolve(RequestContext).requireCurrentUser().id
    const published = resolve(NoticeService).publishedWhere()

    const [notices, [totalRow]] = await Promise.all([
      getDb()
        .select()
        .from(sysNotice)
        .where(published)
        .orderBy(desc(sysNotice.createdAt))
        .limit(10),
      getDb()
        .select({
          value: count(),
        })
        .from(sysNotice)
        .where(published),
    ])
    const readIds = await resolve(NoticeService).getReadIds(userId)

    return {
      total: totalRow?.value ?? 0,
      unreadTotal: await resolve(NoticeService).countUnread(userId),
      data: notices.map(notice => ({
        ...notice,
        isRead: readIds.has(notice.id),
      })),
    }
  },
})
