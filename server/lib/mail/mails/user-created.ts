import type { Mailable } from '../mailable'

/** 账号创建通知邮件的模板数据 */
export interface UserCreatedMailData {
  /** 收件人展示名 */
  userName: string
  /** 登录地址 */
  loginUrl: string
}

/** 账号创建通知邮件模板 */
export class UserCreatedMail implements Mailable<UserCreatedMailData> {
  render(data: UserCreatedMailData) {
    return {
      subject: '账号已创建',
      template: 'user-created',
      context: {
        userName: data.userName,
        loginUrl: data.loginUrl,
      },
    }
  }
}
