import { and, count, desc, eq, exists, like, notExists } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { countUnreadNotices, getReadNoticeIds, publishedNoticeWhere, readNoticeSubquery } from '~server/modules/notice/notices'
import { findCurrentUserNoticePageReqSchema, findCurrentUserNoticePageResSchema } from '~shared/dtos'

/** 收件箱分页，支持按标题、类型、已读状态筛选 */
export default defineValidatedHandler({
  validate: {
    body: findCurrentUserNoticePageReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'CurrentUser_findNoticePage',
      tags: ['CurrentUser'],
      summary: '分页查询当前用户通知',
      responses: openAPIResponses(findCurrentUserNoticePageResSchema()),
    },
  },
  async handler(event) {
    const userId = resolve(RequestContext).requireCurrentUser().id
    const { page, pageSize, noticeTitle, noticeType, isRead } = await event.req.json()
    const readIds = await getReadNoticeIds(userId)
    const readSubquery = readNoticeSubquery(userId)

    const where = and(
      publishedNoticeWhere(),
      noticeTitle
        ? like(sysNotice.noticeTitle, `%${noticeTitle}%`)
        : undefined,
      noticeType
        ? eq(sysNotice.noticeType, noticeType)
        : undefined,
      isRead === true
        ? exists(readSubquery)
        : isRead === false
          ? notExists(readSubquery)
          : undefined,
    )

    const [notices, [totalRow]] = await Promise.all([
      getDb()
        .select()
        .from(sysNotice)
        .where(where)
        .orderBy(desc(sysNotice.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      getDb()
        .select({
          value: count(),
        })
        .from(sysNotice)
        .where(where),
    ])

    return {
      page,
      pageSize,
      total: totalRow?.value ?? 0,
      unreadTotal: await countUnreadNotices(userId),
      data: notices.map(notice => ({
        ...notice,
        isRead: readIds.has(notice.id),
      })),
    }
  },
})
