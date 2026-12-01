import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 账号创建通知邮件的模板数据 */
export interface UserCreatedMailData {
  /** 收件人展示名 */
  userName: string
  /** 登录地址 */
  loginUrl: string
}

/**
 * 账号创建通知邮件模板
 */
@Injectable()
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
