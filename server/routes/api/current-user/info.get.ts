import { defineHandler } from 'nitro/h3'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { requireLogin } from '~server/runtime/guards'
import { currentUserGetInfoResSchema } from '~shared/dtos'

/** 获取当前用户信息（金样：登录 → 快照 → 业务查询 → OpenAPI 元数据） */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUserController_getInfo',
      tags: ['CurrentUser'],
      summary: '获取当前用户信息',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(currentUserGetInfoResSchema()),
        },
      },
    },
  },
  async handler() {
    const currentUser = requireCurrentUser()

    const userInfo = await db.query.sysUser.findFirst({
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
