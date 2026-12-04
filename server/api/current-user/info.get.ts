import { defineHandler } from 'nitro/h3'
import { getDb } from '~server/infra/providers/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { currentUserGetInfoResSchema } from '~shared/dtos'

/** 获取当前用户信息（金样：登录 → 快照 → 业务查询 → OpenAPI 元数据） */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'CurrentUser_getInfo',
      tags: ['CurrentUser'],
      summary: '获取当前用户信息',
      responses: openAPIResponses(currentUserGetInfoResSchema()),
    },
  },
  async handler() {
    const currentUser = requireCurrentUser()

    const userInfo = await getDb().query.sysUser.findFirst({
      where: { userName: currentUser.userName },
      columns: { password: false },
      with: {
        roles: {
          with: { menus: true },
        },
        depts: true,
      },
    })

    return {
      ...userInfo,
      passwordExpired: currentUser.passwordExpired,
    }
  },
})
