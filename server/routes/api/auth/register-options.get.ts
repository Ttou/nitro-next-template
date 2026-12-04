import { defineHandler } from 'nitro/h3'
import { isRegisterEnabled } from '~server/modules/auth/auth'
import { openAPIResponses } from '~server/openapi/schema'
import { authRegisterOptionsResSchema } from '~shared/dtos'

/** 返回自助注册开关，前端据此决定是否展示注册入口 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'Auth_getRegisterOptions',
      tags: ['Auth'],
      summary: '获取注册选项',
      responses: openAPIResponses(authRegisterOptionsResSchema()),
    },
  },
  async handler() {
    return {
      enabled: await isRegisterEnabled(),
    }
  },
})
