import { count, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole, sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { UserQueryService } from '~server/container/modules/auth/user-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findAllocatedUserPageForRoleReqSchema, findAllocatedUserPageForRoleResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** id 为角色 ID，返回已关联该角色的用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    body: findAllocatedUserPageForRoleReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_AUTH_FIND_ALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleAuth_findAllocatedUserPage',
      tags: ['SystemRoleAuth'],
      summary: '查询角色已分配用户分页',
      responses: openAPIResponses(findAllocatedUserPageForRoleResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()

    // 条件只构造一次，列表与 count 共用；是否已关联用子查询表达，省掉一次预查询
    const buildCondition = resolve(UserQueryService).buildAllocatedCondition({
      userName: rest.userName,
      nickName: rest.nickName,
      allocatedUsers: getDb()
        .select({ userId: relUserRole.userId })
        .from(relUserRole)
        .where(eq(relUserRole.roleId, rest.id)),
      allocated: true,
    })

    const [data, [totalRow]] = await Promise.all([
      getDb().query.sysUser.findMany({
        where: { RAW: buildCondition },
        columns: { password: false },
        with: { roles: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      getDb()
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
