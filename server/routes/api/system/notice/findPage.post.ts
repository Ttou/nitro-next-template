import { and, count, desc, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { parseFilterTime } from '~server/lib/date-range'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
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
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = and(
      remainingFields.noticeTitle
        ? like(sysNotice.noticeTitle, `%${remainingFields.noticeTitle}%`)
        : undefined,
      remainingFields.noticeType
        ? eq(sysNotice.noticeType, remainingFields.noticeType)
        : undefined,
      remainingFields.status
        ? eq(sysNotice.status, remainingFields.status)
        : undefined,
      remainingFields.beginTime
        ? and(gte(sysNotice.createdAt, parseFilterTime(remainingFields.beginTime, 'begin')), remainingFields.endTime
            ? lte(sysNotice.createdAt, parseFilterTime(remainingFields.endTime, 'end'))
            : undefined)
        : undefined,
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysNotice).where(where).orderBy(desc(sysNotice.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysNotice).where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
