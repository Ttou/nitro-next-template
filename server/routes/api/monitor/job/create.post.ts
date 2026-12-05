import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysJob } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { assertValidCron } from '~server/container/modules/job/cron'
import { JobSchedulerService } from '~server/container/modules/job/scheduler'
import { findJobTask } from '~server/container/modules/job/tasks'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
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
    OperLogService.operLog({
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
