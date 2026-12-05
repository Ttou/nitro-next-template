import { eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { UserQueryService } from '~server/modules/auth/user-query'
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
    const { page, pageSize, ...remainingFields } = await event.req.json()

    return resolve(UserQueryService).findGrantedUserPage({
      page,
      pageSize,
      userName: remainingFields.userName,
      nickName: remainingFields.nickName,
      allocatedUsers: resolve(Database).client.select({ userId: relUserRole.userId }).from(relUserRole).where(eq(relUserRole.roleId, remainingFields.id)),
      allocated: true,
      relation: 'roles',
    })
  },
})
