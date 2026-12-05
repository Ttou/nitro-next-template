import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthMailService } from '~server/container/modules/auth/auth-mail'
import { AuthSecurityService } from '~server/container/modules/auth/auth-security'
import { openAPIResponses } from '~server/lib/openapi'
import { forgotPasswordReqSchema, forgotPasswordResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 忘记密码
 *
 * 无论邮箱是否存在都返回同一提示；命中用户时生成一次性临时令牌并异步投递邮件。
 */
export default defineValidatedHandler({
  validate: {
    body: forgotPasswordReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Auth_forgotPassword',
      tags: ['Auth'],
      summary: '忘记密码',
      responses: openAPIResponses(forgotPasswordResSchema()),
    },
  },
  async handler(event) {
    const { email } = await event.req.json()

    const [user] = await getDb()
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.email, email),
        eq(sysUser.isAvailable, YesOrNoEnum.YES),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (user && await resolve(AuthSecurityService).allowMailSend('forgot', email)) {
      await resolve(AuthMailService).sendResetPasswordEmail(user)
    }

    return {
      message: '如果该邮箱已注册，重置邮件将在几分钟内送达',
    }
  },
})
