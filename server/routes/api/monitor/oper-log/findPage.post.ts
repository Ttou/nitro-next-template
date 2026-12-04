import { and, count, desc, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMonitorOperLogPageReqSchema, findMonitorOperLogPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询操作日志 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLogController_findPage',
      tags: ['MonitorOperLog'],
      summary: '分页查询操作日志',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findMonitorOperLogPageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = and(
      rest.title
        ? like(sysOperLog.title, `%${rest.title}%`)
        : undefined,
      rest.operName
        ? like(sysOperLog.operName, `%${rest.operName}%`)
        : undefined,
      rest.businessType
        ? eq(sysOperLog.businessType, rest.businessType)
        : undefined,
      rest.beginTime
        ? and(gte(sysOperLog.operateTime, new Date(rest.beginTime)), rest.endTime
            ? lte(sysOperLog.operateTime, new Date(rest.endTime))
            : undefined)
        : undefined,
    )

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysOperLog)
        .where(where)
        .orderBy(desc(sysOperLog.operateTime))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({
          value: count(),
        })
        .from(sysOperLog)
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
