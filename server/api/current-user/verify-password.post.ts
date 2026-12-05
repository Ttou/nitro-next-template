import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { verifyBcrypt } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
import { verifyCurrentUserPasswordReqSchema } from '~shared/dtos'

/** 仅校验密码是否正确，供锁屏解锁使用，不修改任何数据 */
export default defineValidatedHandler({
  validate: {
    body: verifyCurrentUserPasswordReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'CurrentUser_verifyPassword',
      tags: ['CurrentUser'],
      summary: '校验当前用户密码（锁屏解锁）',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const currentUser = resolve(RequestContext).requireCurrentUser()
    const { password } = await event.req.json()

    const [oldRecord] = await getDb()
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
