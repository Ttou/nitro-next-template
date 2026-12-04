import { count, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { buildAllocatedUserCondition } from '~server/runtime/user-query'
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

    // 条件只构造一次，列表与 count 共用；是否已关联用子查询表达，省掉一次预查询
    const buildCondition = buildAllocatedUserCondition({
      userName: rest.userName,
      nickName: rest.nickName,
      allocatedUsers: db
        .select({ userId: relUserRole.userId })
        .from(relUserRole)
        .where(eq(relUserRole.roleId, rest.id)),
      allocated: true,
    })

    const [data, [totalRow]] = await Promise.all([
      db.query.sysUser.findMany({
        where: { RAW: buildCondition },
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
