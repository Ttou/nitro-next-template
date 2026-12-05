import { and, count, desc, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemNoticePageReqSchema, findSystemNoticePageResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 分页查询公告，按创建时间倒序 */
export default defineValidatedHandler({
  validate: {
    body: findSystemNoticePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_NOTICE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemNotice_findPage',
      tags: ['SystemNotice'],
      summary: '查询通知公告分页列表',
      responses: openAPIResponses(findSystemNoticePageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = and(
      rest.noticeTitle
        ? like(sysNotice.noticeTitle, `%${rest.noticeTitle}%`)
        : undefined,
      rest.noticeType
        ? eq(sysNotice.noticeType, rest.noticeType)
        : undefined,
      rest.status
        ? eq(sysNotice.status, rest.status)
        : undefined,
      rest.beginTime
        ? and(gte(sysNotice.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysNotice.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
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
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
