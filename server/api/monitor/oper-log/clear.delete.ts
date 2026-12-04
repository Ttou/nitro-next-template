import { defineHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { getDb } from '~server/infra/providers/db'
import { openAPIResponses } from '~server/lib/openapi'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部操作日志 */
export default defineHandler({
  middleware: [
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
    await getDb().delete(sysOperLog)
  },
})
