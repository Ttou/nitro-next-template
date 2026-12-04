import { defineHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { getDb } from '~server/infra/providers/db'
import { openAPIResponses } from '~server/lib/openapi'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部登录日志 */
export default defineHandler({
  middleware: [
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
    await getDb().delete(sysLoginLog)
  },
})
