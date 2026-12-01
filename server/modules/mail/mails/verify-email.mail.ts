import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 邮箱激活邮件的模板数据 */
export interface VerifyEmailMailData {
  /** 收件人展示名 */
  userName: string
  /** 激活链接 */
  verifyUrl: string
  /** 链接有效期（小时），用于文案提示 */
  expiresHours: number
}

/**
 * 邮箱激活邮件模板
 */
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
