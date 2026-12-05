import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { nextRunAt } from '~server/container/modules/job/cron'
import { buildJobCondition } from '~server/container/modules/job/list-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findMonitorJobPageReqSchema, findMonitorJobPageResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 分页查询定时任务，并为启用的任务计算下次执行时间 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorJobPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_findPage',
      tags: ['MonitorJob'],
      summary: '分页查询定时任务',
      responses: openAPIResponses(findMonitorJobPageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildJobCondition(rest)

    const [rows, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysJob).where(where).orderBy(desc(sysJob.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysJob).where(where),
    ])

    return {
      page,
      pageSize,
      data: rows.map(row => ({
        ...row,
        nextRunAt: row.isAvailable === YesOrNoEnum.YES
          ? nextRunAt(row.cronExpression)
          : undefined,
      })),
      total: totalRow?.value ?? 0,
    }
  },
})
