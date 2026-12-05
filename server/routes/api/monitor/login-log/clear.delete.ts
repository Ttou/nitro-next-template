import { defineHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部登录日志 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_LOGIN_LOG_CLEAR),
    OperLogService.operLog({
      title: '登录日志',
      businessType: OperLogBusinessTypeEnum.CLEAN,
      method: 'MonitorLoginLogController_clear',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorLoginLog_clear',
      tags: ['MonitorLoginLog'],
      summary: '清空登录日志',
      responses: openAPIResponses(),
    },
  },
  async handler() {
    await resolve(Database).client.delete(sysLoginLog)
  },
})
