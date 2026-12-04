import { defineHandler } from 'nitro/h3'
import { isCaptchaEnabled } from '~server/modules/auth/auth'
import { openAPIResponses } from '~server/openapi/schema'
import { authLoginOptionsResSchema } from '~shared/dtos'

/** 返回是否启用图形验证码，供前端决定是否渲染验证码输入框 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'Auth_getLoginOptions',
      tags: ['Auth'],
      summary: '获取登录选项',
      responses: openAPIResponses(authLoginOptionsResSchema()),
    },
  },
  async handler() {
    return {
      captchaEnabled: await isCaptchaEnabled(),
    }
  },
})
