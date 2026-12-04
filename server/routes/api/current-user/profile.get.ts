import { eq } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { defineHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { requireLogin } from '~server/modules/auth/guards'
import { openAPIResponses } from '~server/openapi/schema'
import { currentUserGetProfileResSchema } from '~shared/dtos'

/** 当前用户基础资料，不含角色与部门等关联数据 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUser_getProfile',
      tags: ['CurrentUser'],
      summary: '获取当前用户个人信息',
      responses: openAPIResponses(currentUserGetProfileResSchema()),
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
