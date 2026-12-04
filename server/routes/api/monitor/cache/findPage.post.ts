import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { cacheKey, findCachePage } from '~server/runtime/cache-monitor'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMonitorCachePageReqSchema, findMonitorCachePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 按 `key` 前缀分页扫描缓存，`ttl` 返回毫秒级过期时间戳 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorCachePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_CACHE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorCacheController_findPage',
      tags: ['MonitorCache'],
      summary: '查询缓存列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findMonitorCachePageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { key, page, pageSize } = await event.req.json()
    let pattern = cacheKey(key ?? '*')

    if (!pattern.endsWith(':*')) {
      pattern += ':*'
    }

    return await findCachePage(pattern, page, pageSize)
  },
})
