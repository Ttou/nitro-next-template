import { defineHandler, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { XltAuth } from '~server/container/infra/xlt'
import { createXltHttpContext } from '~server/container/modules/auth/http-context'
import { openAPIResponses } from '~server/lib/openapi'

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
