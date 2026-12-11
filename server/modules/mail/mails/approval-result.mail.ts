import type { Mailable } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'

/** 审批结果通知邮件的数据 */
export interface ApprovalResultMailData {
  /** 收件人展示名 */
  userName: string
  /** 审批标题 */
  title: string
  /** 结果文案：已通过 / 已驳回 / 已撤回 */
  statusLabel: string
  /** 审批意见，可为空 */
  comment?: string
  /** 我的申请地址 */
  resultUrl: string
}

/**
 * 审批结果通知邮件
 *
 * 实例结束时发给发起人（驳回 / 通过），撤回时发给当前节点的待处理审批人。
 */
@Injectable()
export class ApprovalResultMail implements Mailable<ApprovalResultMailData> {
  render(data: ApprovalResultMailData) {
    return {
      subject: `审批结果：${data.title}（${data.statusLabel}）`,
      template: 'approval-result',
      context: {
        userName: data.userName,
        title: data.title,
        statusLabel: data.statusLabel,
        comment: data.comment ?? '',
        resultUrl: data.resultUrl,
      },
    }
  }
}
