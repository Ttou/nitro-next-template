import type { IApprovalInstanceStatusEnum } from '~shared/enums'
import type { IApprovalWorkflowState } from './approval.types'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable, Logger } from '@nestjs/common'
import { SysApprovalInstanceEntity, SysApprovalTaskEntity, SysUserEntity } from '~db/entities'
import { MailService } from '~server/modules/mail'
import { ApprovalInstanceStatusEnum, ApprovalTaskStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 待办类通知：审批标题与节点 */
export interface IApprovalTodoNotice {
  instanceId: string
  title: string
  nodeName: string
}

/** 结果类通知：终态与审批意见 */
export interface IApprovalResultNotice {
  instanceId: string
  title: string
  status: IApprovalInstanceStatusEnum
  comment?: string
}

/** 审批专用的邮件类型 */
type ApprovalMailType = 'approvalTodo' | 'approvalResult' | 'approvalReminder'

/**
 * 审批通知：待办提醒、结果通知与节点超时提醒走邮件队列。
 *
 * 所有方法都只做「尽力通知」：邮件失败只记日志，不影响审批本身的写入；
 * 工作流 step 可能重试，因此发信内容保持幂等（重复发送只是多一封同样的邮件）。
 */
@Injectable()
export class ApprovalNotifier {
  private readonly logger = new Logger(ApprovalNotifier.name)

  constructor(
    private readonly em: EntityManager,
    private readonly mail: MailService,
  ) {}

  /** 新的待办：通知审批人前往处理 */
  async notifyTodo(userIds: string[], notice: IApprovalTodoNotice): Promise<void> {
    await this.sendMails('approvalTodo', userIds, notice.instanceId, user => ({
      userName: user.nickName,
      title: notice.title,
      nodeName: notice.nodeName,
      todoUrl: `${this.mail.getPublicUrl()}/approval/todo`,
    }))
  }

  /** 结果通知：实例结束或撤回时通知发起人 / 待处理审批人 */
  async notifyResult(userIds: string[], notice: IApprovalResultNotice): Promise<void> {
    await this.sendMails('approvalResult', userIds, notice.instanceId, user => ({
      userName: user.nickName,
      title: notice.title,
      statusLabel: ApprovalInstanceStatusEnum.label(notice.status),
      comment: notice.comment,
      resultUrl: `${this.mail.getPublicUrl()}/approval/instance`,
    }))
  }

  /** 节点超时提醒：只提醒当前节点的待处理审批人，不改任何状态 */
  async remindPending(state: IApprovalWorkflowState): Promise<void> {
    const em = this.em.fork()
    const instance = await em.findOne(SysApprovalInstanceEntity, { id: state.instanceId })
    const tasks = await em.find(SysApprovalTaskEntity, {
      instanceId: state.instanceId,
      nodeOrder: state.nodeOrder,
      status: ApprovalTaskStatusEnum.PENDING,
    })

    if (!instance || tasks.length === 0) {
      return
    }

    await this.sendMails('approvalReminder', tasks.map(task => task.approverId), state.instanceId, user => ({
      userName: user.nickName,
      title: instance.title,
      nodeName: state.nodeName,
      todoUrl: `${this.mail.getPublicUrl()}/approval/todo`,
    }))
  }

  /** 批量发信：只发有邮箱的可用用户，失败逐条记日志 */
  private async sendMails(
    mailType: ApprovalMailType,
    userIds: string[],
    instanceId: string,
    buildData: (user: { nickName: string, email?: string | null }) => Record<string, unknown>,
  ): Promise<void> {
    const unique = [
      ...new Set(userIds.filter(Boolean)),
    ]

    if (unique.length === 0) {
      return
    }

    const users = await this.em.fork().find(SysUserEntity, {
      id: { $in: unique },
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
      email: { $ne: null },
    }, {
      fields: ['id', 'nickName', 'email'],
    })
    const recipients = users.filter(user => Boolean(user.email))

    const results = await Promise.allSettled(recipients.map(user => this.mail.enqueue({
      mailType,
      to: user.email as string,
      data: buildData(user),
      bizType: 'approval',
      bizId: instanceId,
    })))

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        this.logger.warn(`审批邮件发送失败（${mailType}，${recipients[index]?.email}）：${String(result.reason)}`)
      }
    })
  }
}
