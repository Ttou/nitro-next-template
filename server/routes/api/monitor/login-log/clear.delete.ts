import { defineHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponses } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部登录日志 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_LOGIN_LOG_CLEAR),
    operLog({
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
    await db.delete(sysLoginLog)
  },
})
