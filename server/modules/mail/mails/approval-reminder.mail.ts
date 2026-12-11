import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 审批节点超时提醒邮件的数据 */
export interface ApprovalReminderMailData {
  /** 收件人展示名 */
  userName: string
  /** 审批标题 */
  title: string
  /** 节点名称 */
  nodeName: string
  /** 待办列表地址 */
  todoUrl: string
}

/**
 * 审批节点超时提醒邮件
 *
 * 工作流等待超过提醒间隔时发给当前节点的待处理审批人，不改变任何状态。
 */
@Injectable()
export class ApprovalReminderMail implements Mailable<ApprovalReminderMailData> {
  render(data: ApprovalReminderMailData) {
    return {
      subject: `审批超时提醒：${data.title}`,
      template: 'approval-reminder',
      context: {
        userName: data.userName,
        title: data.title,
        nodeName: data.nodeName,
        todoUrl: data.todoUrl,
      },
    }
  }
}
