import { and, count, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findSystemPostPageReqSchema, findSystemPostPageResSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 分页查询岗位，支持名称/标识/可用状态与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemPostPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostController_findPage',
      tags: ['SystemPost'],
      summary: '查询岗位分页列表',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findSystemPostPageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = and(
      rest.postName
        ? like(sysPost.postName, `%${rest.postName}%`)
        : undefined,
      rest.postKey
        ? like(sysPost.postKey, `%${rest.postKey}%`)
        : undefined,
      rest.isAvailable
        ? eq(sysPost.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(sysPost.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysPost.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysPost)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({
          value: count(),
        })
        .from(sysPost)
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
