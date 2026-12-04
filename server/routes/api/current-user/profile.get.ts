import { eq } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { defineHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { requireLogin } from '~server/runtime/guards'
import { currentUserGetProfileResSchema } from '~shared/dtos'

/** 当前用户基础资料，不含角色与部门等关联数据 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUserController_getProfile',
      tags: ['CurrentUser'],
      summary: '获取当前用户个人信息',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(currentUserGetProfileResSchema()),
        },
      },
    },
  },
  async handler() {
    const currentUser = requireCurrentUser()

    const [userProfile] = await db
      .select()
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

    return userProfile
      ? omit(userProfile, ['password'])
      : undefined
  },
})
