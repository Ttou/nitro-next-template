import { defineHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { isCaptchaEnabled } from '~server/runtime/auth'
import { authLoginOptionsResSchema } from '~shared/dtos'

/** 返回是否启用图形验证码，供前端决定是否渲染验证码输入框 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'AuthController_getLoginOptions',
      tags: ['Auth'],
      summary: '获取登录选项',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(authLoginOptionsResSchema()),
        },
      },
    },
  },
  async handler() {
    return {
      captchaEnabled: await isCaptchaEnabled(),
    }
  },
})
