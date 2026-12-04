import { defineHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { isRegisterEnabled } from '~server/runtime/auth'
import { authRegisterOptionsResSchema } from '~shared/dtos'

/** 返回自助注册开关，前端据此决定是否展示注册入口 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'AuthController_getRegisterOptions',
      tags: ['Auth'],
      summary: '获取注册选项',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(authRegisterOptionsResSchema()),
        },
      },
    },
  },
  async handler() {
    return {
      enabled: await isRegisterEnabled(),
    }
  },
})
