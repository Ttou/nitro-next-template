import { defineHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部操作日志 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_OPER_LOG_CLEAR),
    OperLogService.operLog({
      title: '操作日志',
      businessType: OperLogBusinessTypeEnum.CLEAN,
      method: 'MonitorOperLogController_clear',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLog_clear',
      tags: ['MonitorOperLog'],
      summary: '清空操作日志',
      responses: openAPIResponses(),
    },
  },
  async handler() {
    await resolve(Database).client.delete(sysOperLog)
  },
})
