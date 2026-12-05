import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { assertValidCron } from '~server/modules/job/cron'
import { scheduleJob, unscheduleJob } from '~server/modules/job/scheduler'
import { findJobTask } from '~server/modules/job/tasks'
import { operLog } from '~server/modules/log/oper-log'
import { updateMonitorJobAvailableReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 启用/停用定时任务：启用时校验处理器与 Cron 后注册排期，停用即移除 */
export default defineValidatedHandler({
  validate: {
    body: updateMonitorJobAvailableReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_TOGGLE_AVAILABLE),
    operLog({
      title: '定时任务',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'MonitorJobController_toggleAvailable',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_toggleAvailable',
      tags: ['MonitorJob'],
      summary: '启用或停用定时任务',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, isAvailable } = await event.req.json()

    const [oldRecord] = await getDb()
      .select({
        id: sysJob.id,
        jobKey: sysJob.jobKey,
        cronExpression: sysJob.cronExpression,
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

    if (isAvailable === YesOrNoEnum.YES) {
      if (!findJobTask(oldRecord.jobKey)) {
        throw new HTTPError({
          status: 400,
          message: ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR),
        })
      }

      assertValidCron(oldRecord.cronExpression)
    }

    await getDb()
      .update(sysJob)
      .set({
        isAvailable,
        updateBy: resolve(RequestContext).requireCurrentUser().userName,
      })
      .where(eq(sysJob.id, id))

    if (isAvailable === YesOrNoEnum.YES) {
      await scheduleJob(oldRecord)
    }
    else {
      await unscheduleJob(id)
    }
  },
})
