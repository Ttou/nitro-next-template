import { defineHandler } from 'nitro/h3'
import { sysJobLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部调度日志 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_JOB_LOG_CLEAR),
    OperLogService.operLog({
      title: '调度日志',
      businessType: OperLogBusinessTypeEnum.CLEAN,
      method: 'MonitorJobLogController_clear',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorJobLog_clear',
      tags: ['MonitorJobLog'],
      summary: '清空调度日志',
      responses: openAPIResponses(),
    },
  },
  async handler() {
    await resolve(Database).client.delete(sysJobLog)
  },
})
