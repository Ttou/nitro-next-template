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
import { createMonitorJobReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 新建定时任务；任务处理器必须已注册，同一处理器可配置多条调度 */
export default defineValidatedHandler({
  validate: {
    body: createMonitorJobReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_CREATE),
    OperLogService.withOperLog({
      title: '定时任务',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'MonitorJobController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJob_create',
      tags: ['MonitorJob'],
      summary: '创建定时任务',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()

    if (!findJobTask(dto.jobKey)) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR),
      })
    }

    assertValidCron(dto.cronExpression)

    const id = generateId()
    const isAvailable = dto.isAvailable ?? YesOrNoEnum.YES

    await resolve(Database).client.insert(sysJob).values({
      ...dto,
      id,
      isAvailable,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })

    if (isAvailable === YesOrNoEnum.YES) {
      await resolve(JobSchedulerService).schedule({
        id,
        jobKey: dto.jobKey,
        cronExpression: dto.cronExpression,
      })
    }
  },
})
