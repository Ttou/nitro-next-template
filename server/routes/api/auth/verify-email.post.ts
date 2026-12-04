import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { verifyEmailReqSchema, verifyEmailResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/** 邮箱激活：临时令牌一次性消费，重复点击旧链接会提示失效 */
export default defineValidatedHandler({
  validate: {
    body: verifyEmailReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'AuthController_verifyEmail',
      tags: ['Auth'],
      summary: '激活邮箱',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(verifyEmailResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { token } = await event.req.json()
    const loginId = await getXltInstance().stpLogic.consumeTempToken(token)

    if (!loginId) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.EMAIL_VERIFY_TOKEN_INVALID_ERROR),
      })
    }

    const [user] = await db
      .select({ id: sysUser.id, isEmailVerified: sysUser.isEmailVerified })
      .from(sysUser)
      .where(and(
        eq(sysUser.id, loginId),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!user) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    if (user.isEmailVerified !== YesOrNoEnum.YES) {
      await db
        .update(sysUser)
        .set({ isEmailVerified: YesOrNoEnum.YES })
        .where(eq(sysUser.id, user.id))
    }

    return {
      message: '账号激活成功，请登录',
    }
  },
})
