import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { JobSchedulerService } from '~server/modules/job/scheduler'
import { OperLogService } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 ID 批量软删除定时任务，并移除对应调度器 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_REMOVE),
    OperLogService.withOperLog({
      title: '定时任务',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'MonitorJobController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_remove',
      tags: ['MonitorJob'],
      summary: '删除定时任务',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()

    await resolve(Database).client.update(sysJob).set({
      isDelete: YesOrNoEnum.YES,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(and(
      inArray(sysJob.id, ids),
      eq(sysJob.isDelete, YesOrNoEnum.NO),
    ))

    await Promise.all(ids.map(id => resolve(JobSchedulerService).unschedule(id)))
  },
})
