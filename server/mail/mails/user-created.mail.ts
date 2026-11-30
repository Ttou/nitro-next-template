import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

export interface UserCreatedMailData {
  userName: string
  loginUrl: string
}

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
