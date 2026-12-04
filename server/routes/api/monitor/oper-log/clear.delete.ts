import { defineHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部操作日志 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_OPER_LOG_CLEAR),
    operLog({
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
    await db.delete(sysOperLog)
  },
})
