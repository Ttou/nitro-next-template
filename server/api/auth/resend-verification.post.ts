import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthMailService } from '~server/container/modules/auth/auth-mail'
import { AuthSecurityService } from '~server/container/modules/auth/auth-security'
import { getClientIp } from '~server/lib/client-ip'
import { openAPIResponses } from '~server/lib/openapi'
import { resendVerificationReqSchema, resendVerificationResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/** 重发激活邮件；无论邮箱是否存在、是否已激活都返回同一提示 */
export default defineValidatedHandler({
  validate: {
    body: resendVerificationReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Auth_resendVerification',
      tags: ['Auth'],
      summary: '重发激活邮件',
      responses: openAPIResponses(resendVerificationResSchema()),
    },
  },
  async handler(event) {
    const { email } = await event.req.json()

    // 与找回密码一致：匿名发信按 IP 限额
    await resolve(AuthSecurityService).assertMailRequestAllowed(getClientIp(event))

    const [user] = await resolve(Database).client.select().from(sysUser).where(and(
      eq(sysUser.email, email),
      eq(sysUser.isEmailVerified, YesOrNoEnum.NO),
      eq(sysUser.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (user && await resolve(AuthSecurityService).allowMailSend('verify', email)) {
      await resolve(AuthMailService).sendVerifyEmail(user)
    }

    return {
      message: '如果该邮箱待激活，激活邮件将在几分钟内送达',
    }
  },
})
