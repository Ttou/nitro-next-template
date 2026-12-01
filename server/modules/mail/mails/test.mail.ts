import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 测试邮件的模板数据 */
export interface TestMailData {
  /** 发送时间，仅用于页面展示 */
  sentAt: string
}

/**
 * 邮件服务连通性测试模板
 */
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
