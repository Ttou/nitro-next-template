import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { allowMailSend, sendVerifyEmail } from '~server/runtime/auth'
import { resendVerificationReqSchema, resendVerificationResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/** 重发激活邮件；无论邮箱是否存在、是否已激活都返回同一提示 */
export default defineValidatedHandler({
  validate: {
    body: resendVerificationReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'AuthController_resendVerification',
      tags: ['Auth'],
      summary: '重发激活邮件',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(resendVerificationResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { email } = await event.req.json()

    const [user] = await db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.email, email),
        eq(sysUser.isEmailVerified, YesOrNoEnum.NO),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (user && await allowMailSend('verify', email)) {
      await sendVerifyEmail(user)
    }

    return {
      message: '如果该邮箱待激活，激活邮件将在几分钟内送达',
    }
  },
})
