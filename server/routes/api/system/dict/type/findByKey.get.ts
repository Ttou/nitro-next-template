import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, getValidatedQuery } from 'nitro/h3'
import { z } from 'zod'
import { sysDictData } from '~db/schema'
import { db } from '~server/compat/db'
import { systemDictCacheKey } from '~server/enums'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { getAppCache, setAppCache } from '~server/runtime/cache'
import { requireLogin } from '~server/runtime/guards'
import { findSystemDictDetailByKeyReqSchema, sysDictDataEntitySchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { parseMs } from '~shared/utils'

/** 与 Nest @CacheTTL('1d') 一致：ms 解析结果直接作为 SETEX 秒数 */
const DICT_CACHE_TTL_SECONDS = parseMs('milliseconds', '1d')

/** 按字典类型查询启用且未删除的字典项，结果缓存 1 天；写操作后按类型失效 */
export default defineValidatedHandler({
  validate: {
    query: findSystemDictDetailByKeyReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictTypeController_findByKey',
      tags: ['SystemDictType'],
      summary: '根据字典类型查询字典数据',
      // nitro-openapi-schemas 不会把 schema 上的 description 提升到参数层，这里显式补齐
      parameters: [
        {
          name: 'dictType',
          in: 'query',
          required: true,
          description: '字典类型',
          schema: { type: 'string' },
        },
      ],
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(z.array(sysDictDataEntitySchema())),
        },
      },
    },
  },
  async handler(event) {
    const { dictType } = await getValidatedQuery(event, findSystemDictDetailByKeyReqSchema())
    const cacheKey = systemDictCacheKey(dictType)
    const cached = await getAppCache<Record<string, unknown>[]>(cacheKey)

    if (cached) {
      return cached
    }

    const data = await db
      .select()
      .from(sysDictData)
      .where(and(
        eq(sysDictData.dictType, dictType),
        eq(sysDictData.isAvailable, YesOrNoEnum.YES),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))

    await setAppCache(cacheKey, data, DICT_CACHE_TTL_SECONDS)

    return data
  },
})
