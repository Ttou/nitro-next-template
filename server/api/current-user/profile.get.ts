import { eq } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { defineHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { currentUserGetProfileResSchema } from '~shared/dtos'

/** 当前用户基础资料，不含角色与部门等关联数据 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'CurrentUser_getProfile',
      tags: ['CurrentUser'],
      summary: '获取当前用户个人信息',
      responses: openAPIResponses(currentUserGetProfileResSchema()),
    },
  },
  async handler() {
    const currentUser = resolve(RequestContext).requireCurrentUser()

    const [userProfile] = await getDb()
      .select()
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

    return userProfile
      ? omit(userProfile, ['password'])
      : undefined
  },
})
