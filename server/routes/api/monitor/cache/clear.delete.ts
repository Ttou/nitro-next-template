import { defineHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { clearCache } from '~server/modules/system/cache'
import { openAPIResponses } from '~server/openapi/schema'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 清空本应用写入的全部缓存 */
export default defineHandler({
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_CACHE_CLEAR),
    operLog({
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
    await clearCache()
  },
})
