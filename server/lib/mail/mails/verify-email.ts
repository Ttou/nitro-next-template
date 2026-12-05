import type { IMailable } from '../mailable'

/** 邮箱激活邮件的模板数据 */
interface IVerifyEmailMailData {
  /** 收件人展示名 */
  userName: string
  /** 激活链接 */
  verifyUrl: string
  /** 链接有效期（小时），用于文案提示 */
  expiresHours: number
}

/** 邮箱激活邮件模板 */
export class VerifyEmailMail implements IMailable<IVerifyEmailMailData> {
  render(data: IVerifyEmailMailData) {
    return {
      subject: '激活账号',
      template: 'verify-email',
      context: {
        userName: data.userName,
        verifyUrl: data.verifyUrl,
        expiresHours: data.expiresHours,
      },
    }
  }
}
