import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthSecurityService } from '~server/container/modules/auth/auth-security'
import { openAPIResponses } from '~server/lib/openapi'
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
      captchaEnabled: await resolve(AuthSecurityService).isCaptchaEnabled(),
    }
  },
})
