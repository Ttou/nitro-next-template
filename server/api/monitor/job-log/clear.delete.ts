import { defineHandler } from 'nitro/h3'
import { sysJobLog } from '~db/schema'
import { getDb } from '~server/infra/providers/db'
import { openAPIResponses } from '~server/lib/openapi'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空全部调度日志 */
export default defineHandler({
  middleware: [
    permission(PermissionEnum.MONITOR_JOB_LOG_CLEAR),
    operLog({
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
    await getDb().delete(sysJobLog)
  },
})
