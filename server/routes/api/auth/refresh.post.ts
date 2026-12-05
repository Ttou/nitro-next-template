import { defineHandler, HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { XltAuth } from '~server/container/infra/xlt'
import { createXltHttpContext } from '~server/container/modules/auth/http-context'
import { openAPIResponses } from '~server/lib/openapi'

/** 刷新登录令牌；旧令牌会被拉黑，前端拿到新令牌后需立即替换 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'Auth_refresh',
      tags: ['Auth'],
      summary: '刷新登录令牌',
      responses: openAPIResponses({ type: 'string' }, { description: '请求成功，返回新令牌' }),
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

    const result = await stpLogic.refreshToken(token)

    if (!result.ok) {
      throw new HTTPError({
        status: 401,
        message: ErrorEnum.label(ErrorEnum.TOKEN_INVALID_ERROR),
      })
    }

    return result.accessToken
  },
})
