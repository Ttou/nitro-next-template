import { inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按 ID 批量物理删除操作日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_OPER_LOG_REMOVE),
    operLog({
      title: '操作日志',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'MonitorOperLogController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLog_remove',
      tags: ['MonitorOperLog'],
      summary: '删除操作日志',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()

    await db
      .delete(sysOperLog)
      .where(inArray(sysOperLog.id, ids))
  },
})
