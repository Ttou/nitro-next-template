import { eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserPost, sysPost, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { allocateUserForPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** id 为岗位 ID，ids 为要加入该岗位的用户 ID 集合（重复分配会去重） */
export default defineValidatedHandler({
  validate: {
    body: allocateUserForPostReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_POST_AUTH_ALLOCATE_USER),
    operLog({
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
    const [post] = await db
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(eq(sysPost.id, id))
      .limit(1)

    if (!post) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR),
      })
    }

    const users = await db
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(inArray(sysUser.id, ids))

    if (users.length === 0) {
      return
    }

    await db
      .insert(relUserPost)
      .ignore()
      .values(users.map(user => ({ userId: user.id, postId: id })))
  },
})
