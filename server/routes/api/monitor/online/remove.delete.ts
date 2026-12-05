import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { XltAuth } from '~server/container/infra/xlt'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 逐个注销所选在线用户的全部会话 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_ONLINE_REMOVE),
    OperLogService.operLog({
      title: '在线用户',
      businessType: OperLogBusinessTypeEnum.FORCE,
      method: 'MonitorOnlineController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOnline_remove',
      tags: ['MonitorOnline'],
      summary: '删除在线用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const { stpLogic } = resolve(XltAuth).instance

    for (const id of ids) {
      await stpLogic.logoutByLoginId(id)
    }
  },
})
