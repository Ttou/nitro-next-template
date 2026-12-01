import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 重置密码邮件的模板数据 */
export interface ResetPasswordMailData {
  /** 收件人展示名 */
  userName: string
  /** 含一次性令牌的重置链接 */
  resetUrl: string
  /** 链接有效期（分钟），用于文案提示 */
  expiresMinutes: number
}

/**
 * 重置密码邮件模板
 */
@Injectable()
export class ResetPasswordMail implements Mailable<ResetPasswordMailData> {
  render(data: ResetPasswordMailData) {
    return {
      subject: '重置密码',
      template: 'reset-password',
      context: {
        userName: data.userName,
        resetUrl: data.resetUrl,
        expiresMinutes: data.expiresMinutes,
      },
    }
  }
}
