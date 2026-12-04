import { defineValidatedHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { cacheKey, findCachePage } from '~server/modules/system/cache'
import { openAPIResponses } from '~server/openapi/schema'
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
      operationId: 'MonitorCache_findPage',
      tags: ['MonitorCache'],
      summary: '查询缓存列表',
      responses: openAPIResponses(findMonitorCachePageResSchema()),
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
