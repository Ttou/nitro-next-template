import { inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysJobLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按 ID 批量物理删除调度日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_LOG_REMOVE),
    OperLogService.operLog({
      title: '调度日志',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'MonitorJobLogController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJobLog_remove',
      tags: ['MonitorJobLog'],
      summary: '删除调度日志',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()

    await resolve(Database).client.delete(sysJobLog).where(inArray(sysJobLog.id, ids))
  },
})
