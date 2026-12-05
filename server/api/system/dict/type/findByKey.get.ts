import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, getQuery } from 'nitro/h3'
import { z } from 'zod'
import { sysDictData } from '~db/schema'
import { systemDictCacheKey } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { CacheService } from '~server/container/modules/system/cache'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemDictDetailByKeyReqSchema, sysDictDataEntitySchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'
import { parseMs } from '~shared/utils'

/** TTL '1d' 经 ms 解析为秒后作为 SETEX 参数 */
const DICT_CACHE_TTL_SECONDS = parseMs('seconds', '1d')

/** 按字典类型查询启用且未删除的字典项，结果缓存 1 天；写操作后按类型失效 */
export default defineValidatedHandler({
  validate: {
    query: findSystemDictDetailByKeyReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'SystemDictType_findByKey',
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
      responses: openAPIResponses(z.array(sysDictDataEntitySchema())),
    },
  },
  async handler(event) {
    // validate.query 已在进入 handler 前校验过，这里直接取已规范化的字符串
    const { dictType } = getQuery<{ dictType: string }>(event)
    const cacheKey = systemDictCacheKey(dictType)
    const cached = await resolve(CacheService).get<Record<string, unknown>[]>(cacheKey)

    if (cached) {
      return cached
    }

    const data = await resolve(Database).client.select().from(sysDictData).where(and(
      eq(sysDictData.dictType, dictType),
      eq(sysDictData.isAvailable, YesOrNoEnum.YES),
      eq(sysDictData.isDelete, YesOrNoEnum.NO),
    ))

    await resolve(CacheService).set(cacheKey, data, DICT_CACHE_TTL_SECONDS)

    return data
  },
})
