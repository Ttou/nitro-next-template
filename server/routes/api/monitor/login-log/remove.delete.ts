import { inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按 ID 批量物理删除登录日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_LOGIN_LOG_REMOVE),
    operLog({
      title: '登录日志',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'MonitorLoginLogController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorLoginLog_remove',
      tags: ['MonitorLoginLog'],
      summary: '删除登录日志',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()

    await db
      .delete(sysLoginLog)
      .where(inArray(sysLoginLog.id, ids))
  },
})
