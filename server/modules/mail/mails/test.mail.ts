import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

export interface TestMailData {
  sentAt: string
}

@Injectable()
export class TestMail implements Mailable<TestMailData> {
  render(data: TestMailData) {
    return {
      subject: '邮件服务测试',
      template: 'test',
      context: {
        sentAt: data.sentAt,
      },
    }
  }
}
