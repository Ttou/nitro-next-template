import { createPublicKey } from 'node:crypto'
import { defineHandler } from 'nitro/h3'
import { readSecretFile } from '~server/compat/secrets'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { authPublicKeyResSchema } from '~shared/dtos'

/** 返回登录密码加密公钥（SPKI DER 的 Base64） */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'AuthController_getPublicKey',
      tags: ['Auth'],
      summary: '获取登录公钥',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(authPublicKeyResSchema()),
        },
      },
    },
  },
  handler() {
    const der = createPublicKey(readSecretFile('auth-rsa-public.pem')).export({ type: 'spki', format: 'der' })

    return {
      algorithm: 'RSA-OAEP-256',
      publicKey: der.toString('base64'),
    }
  },
})
