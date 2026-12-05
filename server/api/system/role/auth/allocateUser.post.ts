import { eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { allocateUserForRoleReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** id 为角色 ID，ids 为要加入该角色的用户 ID 集合（重复分配会去重） */
export default defineValidatedHandler({
  validate: {
    body: allocateUserForRoleReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_AUTH_ALLOCATE_USER),
    OperLogService.operLog({
      title: '角色分配用户',
      businessType: OperLogBusinessTypeEnum.GRANT,
      method: 'SystemRoleAuthController_allocateUser',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleAuth_allocateUser',
      tags: ['SystemRoleAuth'],
      summary: '为角色分配用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, ids } = await event.req.json()
    const [role] = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(eq(sysRole.id, id)).limit(1)

    if (!role) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR),
      })
    }

    const users = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(inArray(sysUser.id, ids))

    if (users.length === 0) {
      return
    }

    await resolve(Database).client.insert(relUserRole).ignore().values(users.map(user => ({ userId: user.id, roleId: id })))
  },
})
