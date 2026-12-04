import { count, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserPost, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { buildAllocatedUserCondition } from '~server/runtime/user-query'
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

    // 条件只构造一次，列表与 count 共用；是否已关联用子查询表达，省掉一次预查询
    const buildCondition = buildAllocatedUserCondition({
      userName: rest.userName,
      nickName: rest.nickName,
      allocatedUsers: db
        .select({ userId: relUserPost.userId })
        .from(relUserPost)
        .where(eq(relUserPost.postId, rest.id)),
      allocated: true,
    })

    const [data, [totalRow]] = await Promise.all([
      db.query.sysUser.findMany({
        where: { RAW: buildCondition },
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
        .where(buildCondition(sysUser)),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
