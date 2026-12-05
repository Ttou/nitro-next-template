import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { CacheService } from '~server/container/modules/system/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { findMonitorCachePageReqSchema, findMonitorCachePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 按 `key` 前缀分页扫描缓存，`ttl` 返回毫秒级过期时间戳 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorCachePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_CACHE_FIND_PAGE),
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
    let pattern = resolve(CacheService).key(key ?? '*')

    if (!pattern.endsWith(':*')) {
      pattern += ':*'
    }

    return await resolve(CacheService).findPage(pattern, page, pageSize)
  },
})
