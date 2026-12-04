import { defineHandler } from 'nitro/h3'
import { clearCache } from '~server/runtime/cache-monitor'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'MonitorCacheController_clear',
      tags: ['MonitorCache'],
      summary: '清空缓存',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler() {
    await clearCache()
  },
})
