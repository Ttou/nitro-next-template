import { count, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserPost, sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { UserQueryService } from '~server/modules/auth/user-query'
import { findAllocatedUserPageForPostReqSchema, findAllocatedUserPageForPostResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** id 为岗位 ID，返回已关联该岗位的用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    body: findAllocatedUserPageForPostReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_AUTH_FIND_ALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostAuth_findAllocatedUserPage',
      tags: ['SystemPostAuth'],
      summary: '查询岗位已分配用户分页',
      responses: openAPIResponses(findAllocatedUserPageForPostResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()

    // 条件只构造一次，列表与 count 共用；是否已关联用子查询表达，省掉一次预查询
    const buildCondition = resolve(UserQueryService).buildAllocatedCondition({
      userName: remainingFields.userName,
      nickName: remainingFields.nickName,
      allocatedUsers: resolve(Database).client.select({ userId: relUserPost.userId }).from(relUserPost).where(eq(relUserPost.postId, remainingFields.id)),
      allocated: true,
    })

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.query.sysUser.findMany({
        where: { RAW: buildCondition },
        columns: { password: false },
        with: { posts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      resolve(Database).client.select({
        value: count(),
      }).from(sysUser).where(buildCondition(sysUser)),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  },
})
