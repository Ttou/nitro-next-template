import { and, count, eq, inArray, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findAllocatedUserPageForRoleReqSchema, findAllocatedUserPageForRoleResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** id 为角色 ID，返回已关联该角色的用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    body: findAllocatedUserPageForRoleReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_ROLE_AUTH_FIND_ALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleAuthController_findAllocatedUserPage',
      tags: ['SystemRoleAuth'],
      summary: '查询角色已分配用户分页',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findAllocatedUserPageForRoleResSchema()),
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
              roles: {
                id: { eq: rest.id },
              },
            },
          ],
        },
        columns: { password: false },
        with: { roles: true },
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
            .select({ userId: relUserRole.userId })
            .from(relUserRole)
            .where(eq(relUserRole.roleId, rest.id))),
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
