import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { verifyBcrypt } from '~server/compat/hash'
import { ErrorEnum } from '~server/enums'
import { openAPIResponses } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { requireLogin } from '~server/runtime/guards'
import { verifyCurrentUserPasswordReqSchema } from '~shared/dtos'

/** 仅校验密码是否正确，供锁屏解锁使用，不修改任何数据 */
export default defineValidatedHandler({
  validate: {
    body: verifyCurrentUserPasswordReqSchema(),
  },
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'CurrentUser_verifyPassword',
      tags: ['CurrentUser'],
      summary: '校验当前用户密码（锁屏解锁）',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const currentUser = requireCurrentUser()
    const { password } = await event.req.json()

    const [oldRecord] = await db
      .select({ password: sysUser.password })
      .from(sysUser)
      .where(eq(sysUser.id, currentUser.id))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    const isMatch = await verifyBcrypt({
      password,
      hash: oldRecord.password,
    })

    if (!isMatch) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.PASSWORD_NOT_MATCH_ERROR),
      })
    }
  },
})
