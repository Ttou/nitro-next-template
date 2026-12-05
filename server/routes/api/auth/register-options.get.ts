import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { openAPIMeta, openAPIResponses } from '~server/lib/openapi'
import { AuthSecurityService } from '~server/modules/auth/auth-security'
import { authRegisterOptionsResSchema } from '~shared/dtos'

/** 返回自助注册开关与验证码开关，前端据此决定是否展示注册入口与验证码 */
export default defineHandler({
  meta: {
    openAPI: openAPIMeta('Auth', 'getRegisterOptions', {
      summary: '获取注册选项',
      responses: openAPIResponses(authRegisterOptionsResSchema()),
    }),
  },
  async handler() {
    return {
      enabled: await resolve(AuthSecurityService).isRegisterEnabled(),
      captchaEnabled: await resolve(AuthSecurityService).isCaptchaEnabled(),
    }
  },
})
