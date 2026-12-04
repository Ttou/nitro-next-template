import { and, count, eq, inArray, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserPost, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findAllocatedUserPageForPostReqSchema, findAllocatedUserPageForPostResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** id 为岗位 ID，返回已关联该岗位的用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    body: findAllocatedUserPageForPostReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_AUTH_FIND_ALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostAuthController_findAllocatedUserPage',
      tags: ['SystemPostAuth'],
      summary: '查询岗位已分配用户分页',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findAllocatedUserPageForPostResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()

    const [data, [totalRow]] = await Promise.all([
      db.query.sysUser.findMany({
        where: {
          AND: [
            rest.userName
              ? {
                  userName: { like: `%${rest.userName}%` },
                }
              : {},
            rest.nickName
              ? {
                  nickName: { like: `%${rest.nickName}%` },
                }
              : {},
            {
              posts: {
                id: { eq: rest.id },
              },
            },
          ],
        },
        columns: { password: false },
        with: { posts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(and(
          rest.userName
            ? like(sysUser.userName, `%${rest.userName}%`)
            : undefined,
          rest.nickName
            ? like(sysUser.nickName, `%${rest.nickName}%`)
            : undefined,
          inArray(sysUser.id, db
            .select({ userId: relUserPost.userId })
            .from(relUserPost)
            .where(eq(relUserPost.postId, rest.id))),
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
