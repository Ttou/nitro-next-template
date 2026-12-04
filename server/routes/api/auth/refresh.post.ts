import { defineHandler, HTTPError } from 'nitro/h3'
import { getXltInstance } from '~server/compat/auth'
import { ErrorEnum } from '~server/enums'
import { requireLogin } from '~server/runtime/guards'
import { createXltHttpContext } from '~server/runtime/http-context'

/** 刷新登录令牌；旧令牌会被拉黑，前端拿到新令牌后需立即替换 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'AuthController_refresh',
      tags: ['Auth'],
      summary: '刷新登录令牌',
      responses: {
        200: {
          description: '请求成功，返回新令牌',
          content: {
            'application/json': {
              schema: { type: 'string' },
            },
          },
        },
      },
    },
  },
  async handler(event) {
    const { stpLogic } = getXltInstance()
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
