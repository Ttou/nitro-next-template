import { defineValidatedHandler } from 'nitro/h3'
import { getXltInstance } from '~server/infra/xlt'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 逐个注销所选在线用户的全部会话 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_ONLINE_REMOVE),
    operLog({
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
    const { stpLogic } = getXltInstance()

    for (const id of ids) {
      await stpLogic.logoutByLoginId(id)
    }
  },
})
