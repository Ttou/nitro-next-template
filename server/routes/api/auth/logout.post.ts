import { defineHandler } from 'nitro/h3'
import { getXltInstance } from '~server/compat/auth'
import { requireLogin } from '~server/runtime/guards'
import { createXltHttpContext } from '~server/runtime/http-context'

/** 注销当前请求携带的令牌，令牌失效后无法再用于访问 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'AuthController_logout',
      tags: ['Auth'],
      summary: '退出',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler(event) {
    const { stpLogic } = getXltInstance()
    const token = await stpLogic.getTokenValue(createXltHttpContext(event))
    await stpLogic.logout(token!)
  },
})
