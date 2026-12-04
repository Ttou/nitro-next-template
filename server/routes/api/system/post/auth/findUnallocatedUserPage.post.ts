import { and, count, eq, like, notInArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserPost, sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema, openAPIValidatedSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findUnallocatedUserPageForPostReqSchema, findUnallocatedUserPageForPostResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 先查出已关联该岗位的用户 ID 再从候选中排除，返回未分配用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    // 别名 DTO 需经 zod-openapi 转换才能保持旧文档的 allOf 引用形态，直接交给生成器会被内联
    body: openAPIValidatedSchema(findUnallocatedUserPageForPostReqSchema()),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_AUTH_FIND_UNALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostAuthController_findUnallocatedUserPage',
      tags: ['SystemPostAuth'],
      summary: '查询岗位未分配用户分页',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findUnallocatedUserPageForPostResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const allocatedUsers = await db
      .select({ userId: relUserPost.userId })
      .from(relUserPost)
      .where(eq(relUserPost.postId, rest.id))
    const allocatedIds = allocatedUsers.map(item => item.userId)

    const [data, [totalRow]] = await Promise.all([
      db.query.sysUser.findMany({
        where: {
          AND: [
            allocatedIds.length > 0
              ? {
                  id: { notIn: allocatedIds },
                }
              : {},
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
          ],
        },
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
        .where(and(
          allocatedIds.length > 0
            ? notInArray(sysUser.id, allocatedIds)
            : undefined,
          rest.userName
            ? like(sysUser.userName, `%${rest.userName}%`)
            : undefined,
          rest.nickName
            ? like(sysUser.nickName, `%${rest.nickName}%`)
            : undefined,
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
