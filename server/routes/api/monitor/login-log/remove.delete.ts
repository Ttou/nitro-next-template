import { inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { OperLogService } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按 ID 批量物理删除登录日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_LOGIN_LOG_REMOVE),
    OperLogService.withOperLog({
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

    await resolve(Database).client.delete(sysLoginLog).where(inArray(sysLoginLog.id, ids))
  },
})
