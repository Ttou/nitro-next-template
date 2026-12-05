import { count } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { permission } from '~server/modules/auth/guards'
import { buildPostCondition } from '~server/modules/system/list-query'
import { findSystemPostPageReqSchema, findSystemPostPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询岗位，支持名称/标识/可用状态与创建时间过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemPostPageReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_POST_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_findPage',
      tags: ['SystemPost'],
      summary: '查询岗位分页列表',
      responses: openAPIResponses(findSystemPostPageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildPostCondition(rest)

    const [data, [totalRow]] = await Promise.all([
      getDb()
        .select()
        .from(sysPost)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      getDb()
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
