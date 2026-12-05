import type { IMailable } from '../mailable'

/** 重置密码邮件的模板数据 */
interface IResetPasswordMailData {
  /** 收件人展示名 */
  userName: string
  /** 含一次性令牌的重置链接 */
  resetUrl: string
  /** 链接有效期（分钟），用于文案提示 */
  expiresMinutes: number
}

/** 重置密码邮件模板 */
export class ResetPasswordMail implements IMailable<IResetPasswordMailData> {
  render(data: IResetPasswordMailData) {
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
