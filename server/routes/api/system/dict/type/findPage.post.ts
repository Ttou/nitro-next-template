import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { buildDictTypeCondition } from '~server/modules/system/system-list-filters'
import { findSystemDictTypePageReqSchema, findSystemDictTypePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询字典类型，支持名称/标识/可用状态与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictTypePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_findPage',
      tags: ['SystemDictType'],
      summary: '查询字典类型分页列表',
      responses: openAPIResponses(findSystemDictTypePageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildDictTypeCondition(remainingFields)

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysDictType).where(where).orderBy(desc(sysDictType.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysDictType).where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
