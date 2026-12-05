import { and, asc, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { z } from 'zod'
import { sysPost } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { findSystemPostListReqSchema, sysPostEntityExcludeRelationSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 查询岗位全量列表（含禁用项），供下拉选择使用 */
export default defineValidatedHandler({
  validate: {
    body: findSystemPostListReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_findList',
      tags: ['SystemPost'],
      summary: '查询岗位列表',
      responses: openAPIResponses(z.array(sysPostEntityExcludeRelationSchema())),
    },
  },
  async handler(event) {
    const { postName, postKey, isAvailable } = await event.req.json()

    return await resolve(Database).client.select().from(sysPost).where(and(
      postName
        ? like(sysPost.postName, `%${postName}%`)
        : undefined,
      postKey
        ? like(sysPost.postKey, `%${postKey}%`)
        : undefined,
      isAvailable
        ? eq(sysPost.isAvailable, isAvailable)
        : undefined,
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    )).orderBy(asc(sysPost.createdAt))
  },
})
