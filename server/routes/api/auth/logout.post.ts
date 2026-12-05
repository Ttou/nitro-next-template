import { defineHandler, HTTPError } from 'nitro/h3'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { XltAuth } from '~server/core/xlt'
import { openAPIResponses } from '~server/lib/openapi'
import { createXltHttpContext } from '~server/lib/xlt/http-context'

/** 注销当前请求携带的令牌，令牌失效后无法再用于访问 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'Auth_logout',
      tags: ['Auth'],
      summary: '退出',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { stpLogic } = resolve(XltAuth).instance
    const token = await stpLogic.getTokenValue(createXltHttpContext(event))

    if (!token) {
      throw new HTTPError({
        status: 401,
        message: ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR),
      })
    }

    await stpLogic.logout(token)
  },
})
