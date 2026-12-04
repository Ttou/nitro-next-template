import { createPublicKey } from 'node:crypto'
import { defineHandler } from 'nitro/h3'
import { readSecretFile } from '~server/compat/secrets'
import { openAPIResponses } from '~server/openapi/schema'
import { authPublicKeyResSchema } from '~shared/dtos'

/** 返回登录密码加密公钥（SPKI DER 的 Base64） */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'Auth_getPublicKey',
      tags: ['Auth'],
      summary: '获取登录公钥',
      responses: openAPIResponses(authPublicKeyResSchema()),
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
