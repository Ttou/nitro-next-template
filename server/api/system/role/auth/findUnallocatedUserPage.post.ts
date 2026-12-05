import { count, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserRole, sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { UserQueryService } from '~server/container/modules/auth/user-query'
import { openAPIResponses, openAPIValidatedSchema } from '~server/lib/openapi'
import { findUnallocatedUserPageForRoleReqSchema, findUnallocatedUserPageForRoleResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 先查出已关联该角色的用户 ID 再从候选中排除，返回未分配用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    // 别名 DTO 需经 zod-openapi 转换才能保持旧文档的 allOf 引用形态，直接交给生成器会被内联
    body: openAPIValidatedSchema(findUnallocatedUserPageForRoleReqSchema()),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_AUTH_FIND_UNALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleAuth_findUnallocatedUserPage',
      tags: ['SystemRoleAuth'],
      summary: '查询角色未分配用户分页',
      responses: openAPIResponses(findUnallocatedUserPageForRoleResSchema()),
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
      allocated: false,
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
