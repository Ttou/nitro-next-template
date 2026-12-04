import { defineValidatedHandler, getQuery, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/enums'
import { getAppCache } from '~server/runtime/cache'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMonitorCacheByKeyReqSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 读取缓存值，键不存在时抛业务错误 */
export default defineValidatedHandler({
  validate: {
    query: findMonitorCacheByKeyReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_CACHE_FIND_BY_KEY),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorCacheController_findByKey',
      tags: ['MonitorCache'],
      summary: '根据键名查询缓存详情',
      // nitro-openapi-schemas 不会把 schema 上的 description 提升到参数层，这里显式补齐
      parameters: [
        {
          name: 'cacheKey',
          in: 'query',
          required: true,
          description: '缓存键名',
          schema: { type: 'string' },
        },
      ],
      responses: {
        200: {
          description: '请求成功',
          content: {
            'application/json': {
              schema: { type: 'object' },
            },
          },
        },
      },
    },
  },
  async handler(event) {
    // validate.query 已在进入 handler 前校验过，这里直接取已规范化的字符串
    const { cacheKey } = getQuery<{ cacheKey: string }>(event)
    const value = await getAppCache(cacheKey)

    if (!value) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CACHE_NOT_FOUND_ERROR),
      })
    }

    return value
  },
})
