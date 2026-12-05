import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { relUserPost } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses, openAPIValidatedSchema } from '~server/lib/openapi'
import { unallocateUserForPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** id 为要移除的岗位 ID，ids 为对应用户 ID 集合 */
export default defineValidatedHandler({
  validate: {
    // 别名 DTO 需经 zod-openapi 转换才能保持旧文档的 allOf 引用形态，直接交给生成器会被内联
    body: openAPIValidatedSchema(unallocateUserForPostReqSchema()),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_AUTH_UNALLOCATE_USER),
    OperLogService.operLog({
      title: '岗位分配用户',
      businessType: OperLogBusinessTypeEnum.GRANT,
      method: 'SystemPostAuthController_unallocateUser',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostAuth_unallocateUser',
      tags: ['SystemPostAuth'],
      summary: '为岗位取消分配用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, ids } = await event.req.json()

    await resolve(Database).client.delete(relUserPost).where(and(
      eq(relUserPost.postId, id),
      inArray(relUserPost.userId, ids),
    ))
  },
})
