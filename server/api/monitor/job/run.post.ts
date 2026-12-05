import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { runJobNow } from '~server/modules/job/scheduler'
import { findJobTask } from '~server/modules/job/tasks'
import { operLog } from '~server/modules/log/oper-log'
import { runMonitorJobReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 手动触发一次任务，立即入队；执行结果稍后可在调度日志中查看 */
export default defineValidatedHandler({
  validate: {
    body: runMonitorJobReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_RUN),
    operLog({
      title: '定时任务',
      businessType: OperLogBusinessTypeEnum.OTHER,
      method: 'MonitorJobController_run',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_run',
      tags: ['MonitorJob'],
      summary: '手动执行定时任务',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id } = await event.req.json()

    const [oldRecord] = await getDb()
      .select({
        id: sysJob.id,
        jobKey: sysJob.jobKey,
      })
      .from(sysJob)
      .where(and(
        eq(sysJob.id, id),
        eq(sysJob.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_NOT_FOUND_ERROR),
      })
    }

    if (!findJobTask(oldRecord.jobKey)) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR),
      })
    }

    await runJobNow(oldRecord, resolve(RequestContext).requireCurrentUser().userName)
  },
})
