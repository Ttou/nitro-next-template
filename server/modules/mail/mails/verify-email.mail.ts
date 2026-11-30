import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

export interface VerifyEmailMailData {
  userName: string
  verifyUrl: string
  expiresHours: number
}

@Injectable()
export class VerifyEmailMail implements Mailable<VerifyEmailMailData> {
  render(data: VerifyEmailMailData) {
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
