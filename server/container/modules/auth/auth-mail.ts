import type { SysUser } from '~db/schema'
import type { MailService } from '~server/container/infra/mail'
import type { XltAuth } from '~server/container/infra/xlt'
import { Component } from '~server/container/component'
import { MailDispatchService } from '~server/container/modules/mail/mail-service'
import { resolve } from '~server/container/registry'
import { logger } from '~server/lib/logger'

/** 邮箱激活临时令牌有效期 */
const EMAIL_VERIFY_TTL = '24h'

/** 激活链接有效期（小时） */
const EMAIL_VERIFY_EXPIRES_HOURS = 24

/** 密码重置临时令牌有效期 */
const RESET_PASSWORD_TTL = '15m'

/** 重置链接有效期（分钟），与令牌保持一致 */
const RESET_PASSWORD_EXPIRES_MINUTES = 15

/** 认证相关邮件：激活与密码重置 */
export class AuthMailService extends Component<{ xlt: XltAuth, mail: MailService }> {
  static override readonly key = 'authMail'
  static override readonly order = 140

  /** 发送激活邮件；发送失败只记录日志，用户可通过重发接口再次获取 */
  async sendVerifyEmail(user: Pick<SysUser, 'id' | 'email' | 'nickName' | 'userName'>): Promise<void> {
    try {
      const token = await this.deps.xlt.instance.stpLogic.createTempToken(user.id, EMAIL_VERIFY_TTL)
      const verifyUrl = `${this.deps.mail.publicUrl}/activate?token=${encodeURIComponent(token)}`

      await resolve(MailDispatchService).enqueue({
        mailType: 'verifyEmail',
        to: user.email!,
        bizType: 'user',
        bizId: user.id,
        data: {
          userName: user.nickName || user.userName,
          verifyUrl,
          expiresHours: EMAIL_VERIFY_EXPIRES_HOURS,
        },
      })
    }
    catch (error) {
      logger.error(error)
    }
  }

  /** 发送密码重置邮件；投递失败只记录日志，避免通过接口探测邮箱是否存在 */
  async sendResetPasswordEmail(user: Pick<SysUser, 'id' | 'email' | 'nickName' | 'userName'>): Promise<void> {
    try {
      const token = await this.deps.xlt.instance.stpLogic.createTempToken(user.id, RESET_PASSWORD_TTL)
      const resetUrl = `${this.deps.mail.publicUrl}/reset-password?token=${encodeURIComponent(token)}`

      await resolve(MailDispatchService).enqueue({
        mailType: 'resetPassword',
        to: user.email!,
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
      logger.error(error)
    }
  }
}
