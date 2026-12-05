import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { CacheService } from '~server/core/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { OperLogService } from '~server/modules/log/oper-log'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空本应用写入的全部缓存 */
export default defineHandler({
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_CACHE_CLEAR),
    OperLogService.withOperLog({
      title: '缓存监控',
      businessType: OperLogBusinessTypeEnum.CLEAN,
      method: 'MonitorCacheController_clear',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorCache_clear',
      tags: ['MonitorCache'],
      summary: '清空缓存',
      responses: openAPIResponses(),
    },
  },
  async handler() {
    await resolve(CacheService).clear()
  },
})
