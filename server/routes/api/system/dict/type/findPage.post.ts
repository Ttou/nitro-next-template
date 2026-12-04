import { and, count, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findSystemDictTypePageReqSchema, findSystemDictTypePageResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 分页查询字典类型，支持名称/标识/可用状态与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemDictTypePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DICT_TYPE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictTypeController_findPage',
      tags: ['SystemDictType'],
      summary: '查询字典类型分页列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findSystemDictTypePageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = and(
      rest.dictName
        ? like(sysDictType.dictName, `%${rest.dictName}%`)
        : undefined,
      rest.dictType
        ? like(sysDictType.dictType, `%${rest.dictType}%`)
        : undefined,
      rest.isAvailable
        ? eq(sysDictType.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(sysDictType.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysDictType.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysDictType.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysDictType)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({
          value: count(),
        })
        .from(sysDictType)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
