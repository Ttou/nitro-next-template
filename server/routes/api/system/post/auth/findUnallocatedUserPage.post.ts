import { eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserPost } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses, openAPIValidatedSchema } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { UserQueryService } from '~server/modules/auth/user-query'
import { findUnallocatedUserPageForPostReqSchema, findUnallocatedUserPageForPostResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 先查出已关联该岗位的用户 ID 再从候选中排除，返回未分配用户（排除密码字段） */
export default defineValidatedHandler({
  validate: {
    // 别名 DTO 需经 zod-openapi 转换才能保持旧文档的 allOf 引用形态，直接交给生成器会被内联
    body: openAPIValidatedSchema(findUnallocatedUserPageForPostReqSchema()),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_AUTH_FIND_UNALLOCATED_USER_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostAuth_findUnallocatedUserPage',
      tags: ['SystemPostAuth'],
      summary: '查询岗位未分配用户分页',
      responses: openAPIResponses(findUnallocatedUserPageForPostResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()

    return resolve(UserQueryService).findGrantedUserPage({
      page,
      pageSize,
      userName: remainingFields.userName,
      nickName: remainingFields.nickName,
      allocatedUsers: resolve(Database).client.select({ userId: relUserPost.userId }).from(relUserPost).where(eq(relUserPost.postId, remainingFields.id)),
      allocated: false,
      relation: 'posts',
    })
  },
})
