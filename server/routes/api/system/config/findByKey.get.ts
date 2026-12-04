import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, getValidatedQuery, HTTPError } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum, systemConfigCacheKey } from '~server/enums'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { getAppCache, setAppCache } from '~server/runtime/cache'
import { requireLogin } from '~server/runtime/guards'
import { findSystemConfigByKeyReqSchema, sysConfigEntitySchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { parseMs } from '~shared/utils'

/** 与 Nest @CacheTTL('1d') 一致：ms 解析结果直接作为 SETEX 秒数 */
const CONFIG_CACHE_TTL_SECONDS = parseMs('milliseconds', '1d')

/** 按 configKey 查询，结果缓存 1 天；写操作会主动清除对应缓存 */
export default defineValidatedHandler({
  validate: {
    query: findSystemConfigByKeyReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfigController_findByKey',
      tags: ['SystemConfig'],
      summary: '根据键名查询系统配置',
      // nitro-openapi-schemas 不会把 schema 上的 description 提升到参数层，这里显式补齐
      parameters: [
        {
          name: 'configKey',
          in: 'query',
          required: true,
          description: '参数键名',
          schema: { type: 'string' },
        },
      ],
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(sysConfigEntitySchema()),
        },
      },
    },
  },
  async handler(event) {
    const { configKey } = await getValidatedQuery(event, findSystemConfigByKeyReqSchema())
    const cacheKey = systemConfigCacheKey(configKey)
    const cached = await getAppCache<Record<string, unknown>>(cacheKey)

    if (cached) {
      return cached
    }

    const [oldRecord] = await db
      .select()
      .from(sysConfig)
      .where(and(
        eq(sysConfig.configKey, configKey),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR),
      })
    }

    await setAppCache(cacheKey, oldRecord, CONFIG_CACHE_TTL_SECONDS)

    return oldRecord
  },
})
