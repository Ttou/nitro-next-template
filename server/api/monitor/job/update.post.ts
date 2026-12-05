import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { assertValidCron } from '~server/modules/job/cron'
import { scheduleJob, unscheduleJob } from '~server/modules/job/scheduler'
import { findJobTask } from '~server/modules/job/tasks'
import { operLog } from '~server/modules/log/oper-log'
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
    permission(PermissionEnum.MONITOR_JOB_UPDATE),
    operLog({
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
    const { id, jobKey, ...rest } = await event.req.json()

    const [oldRecord] = await getDb()
      .select({
        id: sysJob.id,
        isAvailable: sysJob.isAvailable,
      })
      .from(sysJob)
      .where(and(
        eq(sysJob.id, id),
        eq(sysJob.jobKey, jobKey),
        eq(sysJob.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_NOT_FOUND_ERROR),
      })
    }

    assertValidCron(rest.cronExpression)

    const isAvailable = rest.isAvailable ?? oldRecord.isAvailable

    if (isAvailable === YesOrNoEnum.YES && !findJobTask(jobKey)) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR),
      })
    }

    await getDb()
      .update(sysJob)
      .set({
        ...rest,
        isAvailable,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysJob.id, id))

    if (isAvailable === YesOrNoEnum.YES) {
      await scheduleJob({
        id,
        jobKey,
        cronExpression: rest.cronExpression,
      })
    }
    else {
      await unscheduleJob(id)
    }
  },
})
