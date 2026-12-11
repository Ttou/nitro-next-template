import type { IApprovalTemplateSnapshot } from '~shared/types'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { WorkflowClient, WorkflowSchedules } from '@nestjs/workflows'
import dayjs from 'dayjs'
import {
  SysApprovalCcEntity,
  SysApprovalInstanceEntity,
  SysApprovalLogEntity,
  SysApprovalTaskEntity,
  SysApprovalTemplateEntity,
  SysApprovalTemplateNodeEntity,
  SysUserEntity,
} from '~db/entities'
import {
  ApprovalApproverTypeEnum,
  ApprovalInstanceStatusEnum,
  ApprovalTaskStatusEnum,
  YesOrNoEnum,
} from '~shared/enums'
import { evaluateApprovalNodeCondition } from '~shared/utils'
import { ApprovalStreamService } from '../approval-stream.service'
import { ApprovalNotifier } from '../approval.notifier'
import { APPROVAL_PERIODIC_WORKFLOW_NAME, APPROVAL_WORKFLOW_NAME, APPROVAL_WORKFLOW_STATUS } from '../approval.steps'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalDelegationService } from '../delegation/delegation.service'

/** 周期性审批固定使用国内时区，避免服务器时区不同导致 cron 偏移 */
const PERIODIC_TIMEZONE = 'Asia/Shanghai'

/** 模板周期配置同步给调度器时使用的 schedule id */
function scheduleIdOf(templateId: string) {
  return `approval-periodic:${templateId}`
}

/** 日志里统一把未知错误转成可读文本 */
function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : String(error)
}

/**
 * 周期性审批：把模板的 cron 配置同步成 `WorkflowSchedules`，由 `approval-periodic` 工作流按点生成实例。
 *
 * 调度实例只负责「到点创建一张审批单」，后续流转仍走 `approval-instance` 工作流；
 * 自动生成的表单值为空，因此带条件 / 自选审批人的模板需要谨慎使用（保存时会拦截自选节点）。
 */
@Injectable()
export class ApprovalPeriodicService {
  private readonly logger = new Logger(ApprovalPeriodicService.name)

  constructor(
    private readonly em: EntityManager,
    private readonly schedules: WorkflowSchedules,
    private readonly client: WorkflowClient,
    private readonly approverService: ApprovalApproverService,
    private readonly delegationService: ApprovalDelegationService,
    private readonly stream: ApprovalStreamService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  /** 校验 cron 表达式：交给调度器解析，非法直接 400 */
  async validateCron(cron: string) {
    try {
      await this.schedules.preview({
        cron,
        tz: PERIODIC_TIMEZONE,
      }, {
        count: 1,
      })
    }
    catch {
      throw new BadRequestException('周期性发起 cron 表达式不正确')
    }
  }

  /** 模板保存 / 启停 / 删除后同步调度：不可用或停用时移除，否则按最新 cron 覆盖 */
  async syncSchedule(templateId: string) {
    try {
      const template = await this.em.fork().findOne(SysApprovalTemplateEntity, { id: templateId })

      if (!template
        || template.isDelete === YesOrNoEnum.YES
        || template.isAvailable !== YesOrNoEnum.YES
        || template.periodicEnabled !== YesOrNoEnum.YES
        || !template.periodicCron
        || !template.periodicApplicantId) {
        await this.removeSchedule(templateId)
        return
      }

      await this.schedules.upsert(scheduleIdOf(templateId), {
        workflow: APPROVAL_PERIODIC_WORKFLOW_NAME,
        cron: template.periodicCron,
        tz: PERIODIC_TIMEZONE,
        input: {
          templateId,
          applicantId: template.periodicApplicantId,
        },
        overlap: 'skip',
        missed: 'skip',
      })
    }
    catch (error) {
      // 调度同步失败不回滚模板保存，记录日志由运维补偿
      this.logger.warn(`周期性审批调度同步失败（模板 ${templateId}）：${errorMessage(error)}`)
    }
  }

  async removeSchedule(templateId: string) {
    try {
      await this.schedules.remove(scheduleIdOf(templateId))
    }
    catch (error) {
      this.logger.warn(`周期性审批调度移除失败（模板 ${templateId}）：${errorMessage(error)}`)
    }
  }

  /**
   * 工作流步骤：按模板与发起人生成一张审批实例。
   *
   * 返回 `null` 表示本次不生成（模板停用 / 条件全部不满足 / 审批人不可用），
   * 不抛错以免把调度工作流标记为 failed、影响健康检查。
   */
  async submitOccurrence(input: { templateId: string, applicantId: string }) {
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id: input.templateId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template || template.periodicEnabled !== YesOrNoEnum.YES) {
      this.logger.warn(`周期性审批跳过：模板 ${input.templateId} 不存在、已停用或未开启周期性发起`)
      return null
    }

    const applicant = await em.findOne(SysUserEntity, {
      id: input.applicantId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      populate: ['depts'],
    })

    if (!applicant) {
      this.logger.warn(`周期性审批跳过：模板 ${template.templateKey} 的发起人不可用`)
      return null
    }

    const applicantDeptId = applicant.depts[0]?.id ?? null

    const nodes = await em.find(SysApprovalTemplateNodeEntity, {
      templateId: template.id,
    }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })

    if (nodes.length === 0) {
      this.logger.warn(`周期性审批跳过：模板 ${template.templateKey} 没有审批节点`)
      return null
    }

    const snapshot: IApprovalTemplateSnapshot = {
      templateId: template.id,
      templateKey: template.templateKey,
      templateName: template.templateName,
      version: template.version,
      formSchema: template.formSchema,
      ccUserIds: template.ccUserIds ?? [],
      nodes: nodes.map(node => ({
        nodeOrder: node.nodeOrder,
        nodeName: node.nodeName,
        approverType: node.approverType,
        approverValues: node.approverValues,
        multiMode: node.multiMode,
        condition: node.condition ?? null,
      })),
    }

    // 自动生成没有表单值：条件按空表单求值，全部不满足就不生成空单
    snapshot.nodes = snapshot.nodes.filter(node =>
      evaluateApprovalNodeCondition(node.condition, {}))

    if (snapshot.nodes.length === 0) {
      this.logger.warn(`周期性审批跳过：模板 ${template.templateKey} 的条件在当前表单值下没有任何节点`)
      return null
    }

    if (snapshot.nodes.some(node => node.approverType === ApprovalApproverTypeEnum.SELF_SELECT)) {
      this.logger.warn(`周期性审批跳过：模板 ${template.templateKey} 含发起人自选节点`)
      return null
    }

    // 部门主管节点按发起人部门解析负责人；找不到就跳过本次
    for (const node of snapshot.nodes) {
      if (node.approverType !== ApprovalApproverTypeEnum.DEPT_LEADER) {
        continue
      }

      const leaders = await this.approverService.resolveDeptLeader(applicantDeptId)

      if (leaders.length === 0) {
        this.logger.warn(`周期性审批跳过：模板 ${template.templateKey} 的节点「${node.nodeName}」找不到部门负责人`)
        return null
      }

      node.approverValues = leaders
    }

    const firstNode = snapshot.nodes[0]
    const firstApprovers = await this.approverService.resolve(firstNode)

    if (firstApprovers.length === 0) {
      this.logger.warn(`周期性审批跳过：模板 ${template.templateKey} 的首节点没有可用审批人`)
      return null
    }

    const title = `${template.templateName} - ${applicant.userName} - ${dayjs().format('YYYY-MM-DD')}`

    // 周期发起同样应用委托：新任务改派给代理人
    const assignees = await this.delegationService.resolveAssignees(firstApprovers)
    const notifyUserIds = assignees.map(assignee => assignee.approverId)

    const id = await em.transactional(async (tx) => {
      const instance = tx.create(SysApprovalInstanceEntity, {
        templateId: template.id,
        templateSnapshot: snapshot,
        title,
        formData: {},
        applicantId: applicant.id,
        applicantDeptId,
        status: ApprovalInstanceStatusEnum.PENDING,
        currentNodeOrder: firstNode.nodeOrder,
        submittedAt: new Date(),
        workflowStatus: APPROVAL_WORKFLOW_STATUS.running,
      })

      await tx.persist(instance).flush()

      instance.workflowId = instance.id

      for (const assignee of assignees) {
        tx.create(SysApprovalTaskEntity, {
          instanceId: instance.id,
          nodeOrder: firstNode.nodeOrder,
          nodeName: firstNode.nodeName,
          approverId: assignee.approverId,
          originApproverId: assignee.originApproverId,
          status: ApprovalTaskStatusEnum.PENDING,
        })
      }

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: instance.id,
        operatorId: applicant.id,
        action: 'SUBMIT',
        detail: {
          nodeOrder: firstNode.nodeOrder,
          nodeName: firstNode.nodeName,
          periodic: true,
        },
      }))

      for (const ccUserId of new Set(snapshot.ccUserIds ?? [])) {
        if (ccUserId !== applicant.id) {
          tx.persist(tx.create(SysApprovalCcEntity, {
            instanceId: instance.id,
            userId: ccUserId,
            isRead: YesOrNoEnum.NO,
          }))
        }
      }

      await tx.flush()

      await this.client.start(APPROVAL_WORKFLOW_NAME, { instanceId: instance.id }, {
        id: instance.id,
        transaction: tx,
      })

      return instance.id
    })

    await this.stream.publishTodoChanged(notifyUserIds)
    await this.notifier.notifyTodo(notifyUserIds, {
      instanceId: id,
      title,
      nodeName: firstNode.nodeName,
    })

    return id
  }
}
