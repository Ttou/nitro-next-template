import { defineValidatedHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { deleteAppCache } from '~server/modules/system/cache'
import { openAPIResponses } from '~server/openapi/schema'
import { removeMonitorCacheReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按完整键名批量删除缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeMonitorCacheReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_CACHE_REMOVE),
    operLog({
      title: '缓存监控',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'MonitorCacheController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorCache_remove',
      tags: ['MonitorCache'],
      summary: '删除缓存',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { keys } = await event.req.json()

    await deleteAppCache(keys)
  },
})
