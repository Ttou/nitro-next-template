import { defineHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/compat/db'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'MonitorOperLogController_clear',
      tags: ['MonitorOperLog'],
      summary: '清空操作日志',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler() {
    await db.delete(sysOperLog)
  },
})
