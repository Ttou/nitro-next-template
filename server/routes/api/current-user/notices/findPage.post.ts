import { and, count, desc, eq, inArray, like, notInArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { requireLogin } from '~server/runtime/guards'
import { countUnreadNotices, getReadNoticeIds, publishedNoticeWhere } from '~server/runtime/notices'
import { findCurrentUserNoticePageReqSchema, findCurrentUserNoticePageResSchema } from '~shared/dtos'

/** 收件箱分页，支持按标题、类型、已读状态筛选 */
export default defineValidatedHandler({
  validate: {
    body: findCurrentUserNoticePageReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUserController_findNoticePage',
      tags: ['CurrentUser'],
      summary: '分页查询当前用户通知',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findCurrentUserNoticePageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const userId = requireCurrentUser().id
    const { page, pageSize, noticeTitle, noticeType, isRead } = await event.req.json()
    const readIds = await getReadNoticeIds(userId)

    const where = and(
      publishedNoticeWhere(),
      noticeTitle
        ? like(sysNotice.noticeTitle, `%${noticeTitle}%`)
        : undefined,
      noticeType
        ? eq(sysNotice.noticeType, noticeType)
        : undefined,
      isRead === true
        ? inArray(sysNotice.id, [...readIds])
        : isRead === false && readIds.size > 0
          ? notInArray(sysNotice.id, [...readIds])
          : undefined,
    )

    const [notices, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysNotice)
        .where(where)
        .orderBy(desc(sysNotice.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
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
      unreadTotal: await countUnreadNotices(userId, readIds),
      data: notices.map(notice => ({
        ...notice,
        isRead: readIds.has(notice.id),
      })),
    }
  },
})
