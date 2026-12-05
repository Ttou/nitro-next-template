import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses, openAPIValidatedSchema } from '~server/lib/openapi'
import { unallocateUserForRoleReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** id 为要移除的角色 ID，ids 为对应用户 ID 集合 */
export default defineValidatedHandler({
  validate: {
    // 别名 DTO 需经 zod-openapi 转换才能保持旧文档的 allOf 引用形态，直接交给生成器会被内联
    body: openAPIValidatedSchema(unallocateUserForRoleReqSchema()),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_AUTH_UNALLOCATE_USER),
    OperLogService.operLog({
      title: '角色分配用户',
      businessType: OperLogBusinessTypeEnum.GRANT,
      method: 'SystemRoleAuthController_unallocateUser',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleAuth_unallocateUser',
      tags: ['SystemRoleAuth'],
      summary: '为角色取消分配用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, ids } = await event.req.json()

    await resolve(Database).client.delete(relUserRole).where(and(
      eq(relUserRole.roleId, id),
      inArray(relUserRole.userId, ids),
    ))
  },
})
