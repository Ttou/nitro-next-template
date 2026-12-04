import { and, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice, sysNoticeRead } from '~db/schema'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { requireLogin } from '~server/modules/auth/guards'
import { countUnreadNotices, getReadNoticeIds, publishedNoticeWhere } from '~server/modules/notice/notices'
import { openAPIResponses } from '~server/openapi/schema'
import { readCurrentUserNoticesReqSchema, readCurrentUserNoticesResSchema } from '~shared/dtos'

/** 标记通知已读；all 为 true 时标记全部已发布公告 */
export default defineValidatedHandler({
  validate: {
    body: readCurrentUserNoticesReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUser_readNotices',
      tags: ['CurrentUser'],
      summary: '标记当前用户通知已读',
      responses: openAPIResponses(readCurrentUserNoticesResSchema()),
    },
  },
  async handler(event) {
    const userId = requireCurrentUser().id
    const { all, ids } = await event.req.json()

    const notices = await db
      .select({ id: sysNotice.id })
      .from(sysNotice)
      .where(and(
        publishedNoticeWhere(),
        all
          ? undefined
          : inArray(sysNotice.id, ids),
      ))
    const readIds = await getReadNoticeIds(userId)
    const missing = notices.filter(notice => !readIds.has(notice.id))

    if (missing.length > 0) {
      await db
        .insert(sysNoticeRead)
        .values(missing.map(notice => ({
          userId,
          noticeId: notice.id,
        })))
    }

    return {
      unreadTotal: await countUnreadNotices(userId),
    }
  },
})
