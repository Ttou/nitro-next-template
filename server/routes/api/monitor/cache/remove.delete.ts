import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { CacheService } from '~server/core/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { OperLogService } from '~server/modules/log/oper-log'
import { removeMonitorCacheReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按完整键名批量删除缓存 */
export default defineValidatedHandler({
  validate: {
    body: removeMonitorCacheReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_CACHE_REMOVE),
    OperLogService.withOperLog({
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

    await resolve(CacheService).delete(keys)
  },
})
