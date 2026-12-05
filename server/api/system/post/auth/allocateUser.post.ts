import { eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserPost, sysPost, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { allocateUserForPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** id 为岗位 ID，ids 为要加入该岗位的用户 ID 集合（重复分配会去重） */
export default defineValidatedHandler({
  validate: {
    body: allocateUserForPostReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_AUTH_ALLOCATE_USER),
    OperLogService.operLog({
      title: '岗位分配用户',
      businessType: OperLogBusinessTypeEnum.GRANT,
      method: 'SystemPostAuthController_allocateUser',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPostAuth_allocateUser',
      tags: ['SystemPostAuth'],
      summary: '为岗位分配用户',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, ids } = await event.req.json()
    const [post] = await resolve(Database).client.select({ id: sysPost.id }).from(sysPost).where(eq(sysPost.id, id)).limit(1)

    if (!post) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR),
      })
    }

    const users = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(inArray(sysUser.id, ids))

    if (users.length === 0) {
      return
    }

    await resolve(Database).client.insert(relUserPost).ignore().values(users.map(user => ({ userId: user.id, postId: id })))
  },
})
