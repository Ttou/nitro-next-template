import { defineHandler } from 'nitro/h3'
import { getXltInstance } from '~server/infra/xlt'
import { requireLogin } from '~server/modules/auth/guards'
import { createXltHttpContext } from '~server/modules/auth/http-context'
import { openAPIResponses } from '~server/openapi/schema'

/** 注销当前请求携带的令牌，令牌失效后无法再用于访问 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'Auth_logout',
      tags: ['Auth'],
      summary: '退出',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { stpLogic } = getXltInstance()
    const token = await stpLogic.getTokenValue(createXltHttpContext(event))
    await stpLogic.logout(token!)
  },
})
