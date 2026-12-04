import { count, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema, openAPIValidatedSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { buildAllocatedUserCondition } from '~server/runtime/user-query'
import { findUnallocatedUserPageForRoleReqSchema, findUnallocatedUserPageForRoleResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 先查出已关联该角色的用户 ID 再从候选中排除，返回未分配用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    // 别名 DTO 需经 zod-openapi 转换才能保持旧文档的 allOf 引用形态，直接交给生成器会被内联
    body: openAPIValidatedSchema(findUnallocatedUserPageForRoleReqSchema()),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_ROLE_AUTH_FIND_UNALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleAuthController_findUnallocatedUserPage',
      tags: ['SystemRoleAuth'],
      summary: '查询角色未分配用户分页',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findUnallocatedUserPageForRoleResSchema()),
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
      allocated: false,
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
