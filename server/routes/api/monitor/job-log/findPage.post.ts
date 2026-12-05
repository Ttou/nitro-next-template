import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysJobLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { buildJobLogCondition } from '~server/modules/job/job-list-filters'
import { findMonitorJobLogPageReqSchema, findMonitorJobLogPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询定时任务执行日志 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorJobLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJobLog_findPage',
      tags: ['MonitorJobLog'],
      summary: '分页查询调度日志',
      responses: openAPIResponses(findMonitorJobLogPageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildJobLogCondition(remainingFields)

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysJobLog).where(where).orderBy(desc(sysJobLog.startedAt)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysJobLog).where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
