import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { logger } from '~server/compat/logger'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { allowMailSend } from '~server/runtime/auth'
import { getPublicUrl } from '~server/runtime/mail'
import { enqueueMail } from '~server/runtime/mail-service'
import { forgotPasswordReqSchema, forgotPasswordResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/** 密码重置临时令牌有效期 */
const RESET_PASSWORD_TTL = '15m'

/** 重置链接有效期（分钟），与令牌保持一致 */
const RESET_PASSWORD_EXPIRES_MINUTES = 15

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
      operationId: 'AuthController_forgotPassword',
      tags: ['Auth'],
      summary: '忘记密码',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(forgotPasswordResSchema()),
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
        eq(sysUser.isAvailable, YesOrNoEnum.YES),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (user && await allowMailSend('forgot', email)) {
      try {
        const token = await getXltInstance().stpLogic.createTempToken(user.id, RESET_PASSWORD_TTL)
        const resetUrl = `${getPublicUrl()}/reset-password?token=${encodeURIComponent(token)}`

        await enqueueMail({
          mailType: 'resetPassword',
          to: email,
          bizType: 'user',
          bizId: user.id,
          data: {
            userName: user.nickName || user.userName,
            resetUrl,
            expiresMinutes: RESET_PASSWORD_EXPIRES_MINUTES,
          },
        })
      }
      catch (error) {
        // 邮件投递失败不回传，避免通过接口探测邮箱是否存在
        logger.error(error)
      }
    }

    return {
      message: '如果该邮箱已注册，重置邮件将在几分钟内送达',
    }
  },
})
