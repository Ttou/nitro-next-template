import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { unscheduleJob } from '~server/modules/job/scheduler'
import { operLog } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 ID 批量软删除定时任务，并移除对应调度器 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.MONITOR_JOB_REMOVE),
    operLog({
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

    await getDb()
      .update(sysJob)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(and(
        inArray(sysJob.id, ids),
        eq(sysJob.isDelete, YesOrNoEnum.NO),
      ))

    await Promise.all(ids.map(id => unscheduleJob(id)))
  },
})
