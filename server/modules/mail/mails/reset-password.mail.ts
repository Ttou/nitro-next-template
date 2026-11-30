import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

export interface ResetPasswordMailData {
  userName: string
  resetUrl: string
  expiresMinutes: number
}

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
