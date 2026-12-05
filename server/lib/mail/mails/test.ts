import type { IMailable } from '../mailable'

/** 测试邮件的模板数据 */
interface ITestMailData {
  /** 发送时间，仅用于页面展示 */
  sentAt: string
}

/** 邮件服务连通性测试模板 */
export class TestMail implements IMailable<ITestMailData> {
  render(data: ITestMailData) {
    return {
      subject: '邮件服务测试',
      template: 'test',
      context: {
        sentAt: data.sentAt,
      },
    }
  }
}
