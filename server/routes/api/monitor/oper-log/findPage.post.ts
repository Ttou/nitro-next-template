import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { buildOperLogCondition } from '~server/modules/log/log-list-filters'
import { findMonitorOperLogPageReqSchema, findMonitorOperLogPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询操作日志 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLog_findPage',
      tags: ['MonitorOperLog'],
      summary: '分页查询操作日志',
      responses: openAPIResponses(findMonitorOperLogPageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildOperLogCondition(remainingFields)

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysOperLog).where(where).orderBy(desc(sysOperLog.operateTime)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysOperLog).where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
