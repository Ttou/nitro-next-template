import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 审批待办提醒邮件的数据 */
export interface ApprovalTodoMailData {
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
 * 审批待办提醒邮件
 *
 * 新的待办产生时发送给审批人，点击按钮进入「待我审批」。
 */
@Injectable()
export class ApprovalTodoMail implements Mailable<ApprovalTodoMailData> {
  render(data: ApprovalTodoMailData) {
    return {
      subject: `待办提醒：${data.title}`,
      template: 'approval-todo',
      context: {
        userName: data.userName,
        title: data.title,
        nodeName: data.nodeName,
        todoUrl: data.todoUrl,
      },
    }
  }
}
