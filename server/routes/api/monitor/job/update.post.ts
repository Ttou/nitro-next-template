import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { assertValidCron } from '~server/lib/cron'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { findJobTask } from '~server/modules/job/job-tasks'
import { JobSchedulerService } from '~server/modules/job/scheduler'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateMonitorJobReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 更新定时任务：jobKey 创建后不可修改，按 id + jobKey 定位；
 * 启用状态或 Cron 变化后重建调度器，停用时移除排期。
 */
export default defineValidatedHandler({
  validate: {
    body: updateMonitorJobReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_UPDATE),
    OperLogService.withOperLog({
      title: '定时任务',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'MonitorJobController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_update',
      tags: ['MonitorJob'],
      summary: '更新定时任务',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, jobKey, ...remainingFields } = await event.req.json()

    const [oldRecord] = await resolve(Database).client.select({
      id: sysJob.id,
      isAvailable: sysJob.isAvailable,
    }).from(sysJob).where(and(
      eq(sysJob.id, id),
      eq(sysJob.jobKey, jobKey),
      eq(sysJob.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_NOT_FOUND_ERROR),
      })
    }

    assertValidCron(remainingFields.cronExpression)

    const isAvailable = remainingFields.isAvailable ?? oldRecord.isAvailable

    if (isAvailable === YesOrNoEnum.YES && !findJobTask(jobKey)) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysJob).set({
      ...remainingFields,
      isAvailable,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysJob.id, id))

    if (isAvailable === YesOrNoEnum.YES) {
      await resolve(JobSchedulerService).schedule({
        id,
        jobKey,
        cronExpression: remainingFields.cronExpression,
      })
    }
    else {
      await resolve(JobSchedulerService).unschedule(id)
    }
  },
})
