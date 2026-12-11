import type { FilterQuery } from '@mikro-orm/mysql'
import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { FindApprovalTaskPageReqDto, FindMyApprovalCcPageReqDto, FindMyApprovalInstancePageReqDto, SubmitApprovalInstanceReqDto } from '~shared/dtos'
import type { IApprovalInstanceStatusEnum, IApprovalTaskStatusEnum } from '~shared/enums'
import type { IApprovalFormRule, IApprovalFormValue, IApprovalNodeSnapshot, IApprovalTemplateSnapshot } from '~shared/types'
import type { ApprovalDecisionPayload } from '../approval.signals'
import type { IApprovalWorkflowState } from '../approval.types'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { WorkflowClient } from '@nestjs/workflows'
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
import { ContextService } from '~server/modules/context'
import { ApprovalApproverTypeEnum, ApprovalInstanceStatusEnum, ApprovalTaskStatusEnum, YesOrNoEnum } from '~shared/enums'
import { evaluateApprovalNodeCondition, flattenApprovalRules, isApprovalRuleRequired, isApprovalValueEmpty } from '~shared/utils'
import { ApprovalStreamService } from '../approval-stream.service'
import { ApprovalNotifier } from '../approval.notifier'
import { APPROVAL_WORKFLOW_NAME, APPROVAL_WORKFLOW_STATUS } from '../approval.steps'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalDelegationService } from '../delegation/delegation.service'
import { ApprovalTemplateService } from '../template/template.service'

/** 数值类控件：form-create 的 inputNumber / number 都按数字校验 */
const NUMBER_RULE_TYPES = new Set(['inputNumber', 'number'])
/** 多值控件：校验数组且元素必须在 options 内 */
const ARRAY_RULE_TYPES = new Set(['checkbox', 'multiSelect'])
/** 单值选择控件：取值必须在 options 内 */
const SINGLE_SELECT_RULE_TYPES = new Set(['select', 'radio'])

/** 读取规则 props 里的数值配置（如 maxlength / limit / min / max） */
function readNumberProp(rule: IApprovalFormRule, key: string): number | undefined {
  const value = rule.props?.[key]

  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

/**
 * 审批实例服务：HTTP 端点的发起 / 查询 / 撤回，以及工作流步骤需要的状态读写。
 *
 * 分工（见 docs/approval-plan.md §2.2）：HTTP 端点写业务表并发信号 / 启动工作流，
 * 节点推进只由工作流的 `apply-decision` 步骤调 `applyDecision()` 完成。
 */
@Injectable()
export class ApprovalInstanceService {
  private readonly logger = new Logger(ApprovalInstanceService.name)

  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
    private readonly approverService: ApprovalApproverService,
    private readonly delegationService: ApprovalDelegationService,
    private readonly templateService: ApprovalTemplateService,
    private readonly transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
    private readonly client: WorkflowClient,
    private readonly stream: ApprovalStreamService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  /** 发起页可选模板：只返回启用中的，并附上需要申请人自选审批人的节点 */
  async findAvailableTemplateList() {
    const templates = await this.templateService.findAvailableList()

    if (templates.length === 0) {
      return []
    }

    const nodes = await this.em.fork().find(SysApprovalTemplateNodeEntity, {
      templateId: {
        $in: templates.map(template => template.id),
      },
      approverType: ApprovalApproverTypeEnum.SELF_SELECT,
    }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })
    const nodeMap = new Map<string, SysApprovalTemplateNodeEntity[]>()

    for (const node of nodes) {
      nodeMap.set(node.templateId, [
        ...nodeMap.get(node.templateId) ?? [],
        node,
      ])
    }

    return templates.map(template => ({
      ...wrap(template).toObject(),
      selfSelectNodes: (nodeMap.get(template.id) ?? []).map(node => ({
        nodeOrder: node.nodeOrder,
        nodeName: node.nodeName,
        multiMode: node.multiMode,
      })),
    }))
  }

  /** 自选审批人候选人：申请人没有用户管理权限，只暴露 ID 与昵称 */
  async findApproverCandidates() {
    const candidates = await this.em.fork().find(SysUserEntity, {
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      fields: ['id', 'nickName'],
      orderBy: {
        userName: 'asc',
      },
    })

    return candidates.map(candidate => ({
      id: candidate.id,
      nickName: candidate.nickName,
    }))
  }

  /**
   * 发起审批：实例 + 首个节点任务 + 日志 + 工作流启动在同一事务里。
   *
   * 模板与节点在这里冻进快照；首个节点解析不到审批人时直接拒绝，不产生空单。
   */
  async submit(dto: SubmitApprovalInstanceReqDto) {
    const user = this.contextService.getCurrentUser()
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id: dto.templateId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template) {
      throw new BadRequestException('审批模板不存在或已停用')
    }

    // 驳回后重新提交：只允许原发起人用原模板重提，且原单必须已驳回
    if (dto.resubmitFromId) {
      const origin = await em.findOne(SysApprovalInstanceEntity, {
        id: dto.resubmitFromId,
        isDelete: YesOrNoEnum.NO,
      })

      if (!origin) {
        throw new BadRequestException('原审批不存在')
      }

      if (origin.applicantId !== user.id) {
        throw new ForbiddenException('只能重新提交自己的申请')
      }

      if (origin.status !== ApprovalInstanceStatusEnum.REJECTED) {
        throw new BadRequestException('只有已驳回的审批可以重新提交')
      }

      if (origin.templateId !== template.id) {
        throw new BadRequestException('重新提交必须使用原审批模板')
      }
    }

    const nodes = await em.find(SysApprovalTemplateNodeEntity, {
      templateId: template.id,
    }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })

    if (nodes.length === 0) {
      throw new BadRequestException('审批模板没有配置审批节点')
    }

    this.validateFormData(template.formSchema, dto.formData)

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

    // 条件只在提交时求值一次：不满足的节点直接剔除，快照里只留本次要走的节点
    const activeNodes = snapshot.nodes.filter(node =>
      evaluateApprovalNodeCondition(node.condition, dto.formData))
    const skippedNodes = snapshot.nodes.filter(node => !activeNodes.includes(node))

    if (activeNodes.length === 0) {
      throw new BadRequestException('当前表单值不满足任何审批节点的条件，请检查模板配置')
    }

    snapshot.nodes = activeNodes

    // 自选节点由申请人选择审批人，选择结果随快照冻结，后续推进按用户 ID 解析
    await this.fillSelfSelectedApprovers(snapshot.nodes, dto.nodeApprovers)

    // 部门主管节点按发起人部门逐级向上查找负责人，同样冻结进快照
    await this.fillDeptLeaderApprovers(snapshot.nodes, user.deptIds?.[0])

    const firstNode = snapshot.nodes[0]
    const firstApprovers = await this.approverService.resolve(firstNode)

    if (firstApprovers.length === 0) {
      throw new BadRequestException(`节点「${firstNode.nodeName}」没有可用的审批人`)
    }

    // 生效中的委托把新任务改派给代理人，原审批人记在任务的 originApproverId 上
    const firstAssignees = await this.delegationService.resolveAssignees(firstApprovers)
    const firstNotifyUserIds = firstAssignees.map(assignee => assignee.approverId)

    const title = dto.title?.trim() || `${template.templateName} - ${user.userName} - ${dayjs().format('YYYY-MM-DD')}`

    const id = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const instance = tx.create(SysApprovalInstanceEntity, {
        templateId: template.id,
        templateSnapshot: snapshot,
        title,
        formData: dto.formData,
        resubmitFromId: dto.resubmitFromId ?? null,
        applicantId: user.id,
        applicantDeptId: user.deptIds?.[0] ?? null,
        status: ApprovalInstanceStatusEnum.PENDING,
        currentNodeOrder: firstNode.nodeOrder,
        submittedAt: new Date(),
        workflowStatus: APPROVAL_WORKFLOW_STATUS.running,
      })

      await tx.persist(instance).flush()

      // 工作流 id 用实例 id：同 id 重复启动只会复用已有实例，天然幂等
      instance.workflowId = instance.id

      for (const assignee of firstAssignees) {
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
        operatorId: user.id,
        action: 'SUBMIT',
        detail: {
          nodeOrder: firstNode.nodeOrder,
          nodeName: firstNode.nodeName,
          // 条件不满足被跳过的节点，便于发起后核对走了哪条分支
          skippedNodes: skippedNodes.map(node => ({
            nodeOrder: node.nodeOrder,
            nodeName: node.nodeName,
          })),
        },
      }))

      // 抄送只知会：按快照展开，发起人自己被抄送没有意义
      for (const ccUserId of new Set(snapshot.ccUserIds ?? [])) {
        if (ccUserId !== user.id) {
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

    // 首个节点审批人的待办变了，提交成功后再推送（事务已提交，推送失败不影响业务）
    await this.stream.publishTodoChanged(firstNotifyUserIds)
    await this.notifier.notifyTodo(firstNotifyUserIds, {
      instanceId: id,
      title,
      nodeName: firstNode.nodeName,
    })

    return { id }
  }

  /**
   * 把申请人选择的审批人写入自选节点。
   *
   * 只处理本次生效的节点（条件不满足的节点已在快照里剔除），选择结果冻结进快照，
   * 后续节点推进与详情展示都无需再关心审批人来源。
   */
  private async fillSelfSelectedApprovers(
    nodes: IApprovalNodeSnapshot[],
    selections: SubmitApprovalInstanceReqDto['nodeApprovers'],
  ) {
    const selectionMap = new Map((selections ?? []).map(item => [item.nodeOrder, item.approverIds]))

    for (const node of nodes) {
      if (node.approverType !== ApprovalApproverTypeEnum.SELF_SELECT) {
        continue
      }

      const approverIds = [
        ...new Set(selectionMap.get(node.nodeOrder) ?? []),
      ]

      if (approverIds.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」需要由发起人选择审批人`)
      }

      const validIds = await this.approverService.resolve({
        ...node,
        approverValues: approverIds,
      })

      if (validIds.length !== approverIds.length) {
        throw new BadRequestException(`节点「${node.nodeName}」选择的审批人不可用，请重新选择`)
      }

      node.approverValues = validIds
    }
  }

  /**
   * 部门主管节点：按发起人部门逐级向上查找负责人并写入快照。
   *
   * 任何生效的部门主管节点找不到负责人都拒绝发起，避免生成无人可审的实例。
   */
  private async fillDeptLeaderApprovers(nodes: IApprovalNodeSnapshot[], deptId?: string | null) {
    for (const node of nodes) {
      if (node.approverType !== ApprovalApproverTypeEnum.DEPT_LEADER) {
        continue
      }

      const leaders = await this.approverService.resolveDeptLeader(deptId)

      if (leaders.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」找不到发起人部门的负责人，请先在部门设置中配置负责人`)
      }

      node.approverValues = leaders
    }
  }

  /** 我的申请：按发起人过滤 */
  async findMinePage(dto: FindMyApprovalInstancePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const user = this.contextService.getCurrentUser()
    const where: FilterQuery<SysApprovalInstanceEntity> = {
      applicantId: user.id,
      isDelete: YesOrNoEnum.NO,
      ...(rest.status
        ? {
            status: rest.status,
          }
        : {}),
      ...this.titleAndTimeFilter(rest),
    }

    const [data, total] = await this.em.fork().findAndCount(SysApprovalInstanceEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })

    return { page, pageSize, data, total }
  }

  /** 待我审批：按「我的待处理任务」分页，附带实例信息 */
  async findTodoPage(dto: FindApprovalTaskPageReqDto) {
    return await this.findTaskPage(dto, [ApprovalTaskStatusEnum.PENDING])
  }

  /** 我审批的：我处理过的任务（含被跳过） */
  async findDonePage(dto: FindApprovalTaskPageReqDto) {
    return await this.findTaskPage(dto, [
      ApprovalTaskStatusEnum.APPROVED,
      ApprovalTaskStatusEnum.REJECTED,
      ApprovalTaskStatusEnum.SKIPPED,
    ])
  }

  /** 待办数量：顶栏角标 */
  async todoCount() {
    const user = this.contextService.getCurrentUser()
    const count = await this.em.fork().count(SysApprovalTaskEntity, {
      approverId: user.id,
      status: ApprovalTaskStatusEnum.PENDING,
    })

    return { count }
  }

  /**
   * 抄送我的：以抄送记录为入口分页，附上实例信息。
   *
   * 先取本人的抄送记录（数量有限），再按实例条件分页，保证排序与筛选都落在实例上。
   */
  async findCcPage(dto: FindMyApprovalCcPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const em = this.em.fork()
    const user = this.contextService.getCurrentUser()
    const ccRows = await em.find(SysApprovalCcEntity, {
      userId: user.id,
      ...(rest.isRead
        ? {
            isRead: rest.isRead,
          }
        : {}),
    })

    if (ccRows.length === 0) {
      return { page, pageSize, data: [], total: 0 }
    }

    const ccMap = new Map(ccRows.map(row => [row.instanceId, row]))
    const where: FilterQuery<SysApprovalInstanceEntity> = {
      id: {
        $in: [
          ...ccMap.keys(),
        ],
      },
      isDelete: YesOrNoEnum.NO,
      ...(rest.status
        ? {
            status: rest.status,
          }
        : {}),
      ...this.titleAndTimeFilter(rest),
    }
    const [instances, total] = await em.findAndCount(SysApprovalInstanceEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })
    const data = instances.flatMap((instance) => {
      const cc = ccMap.get(instance.id)

      return cc
        ? [
            {
              ...wrap(instance).toObject(),
              ccId: cc.id,
              isRead: cc.isRead,
            },
          ]
        : []
    })

    return { page, pageSize, data, total }
  }

  /** 实例详情：实例 + 节点进度（含任务与审批人姓名）+ 日志 + 我的待办 */
  async findDetail(id: string) {
    const em = this.em.fork()
    const instance = await em.findOne(SysApprovalInstanceEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!instance) {
      throw new NotFoundException('审批实例不存在')
    }

    const tasks = await em.find(SysApprovalTaskEntity, { instanceId: id }, {
      orderBy: {
        nodeOrder: 'asc',
        createdAt: 'asc',
      },
    })
    const user = this.contextService.getCurrentUser()
    const cc = await em.findOne(SysApprovalCcEntity, {
      instanceId: id,
      userId: user.id,
    })
    const isParticipant = instance.applicantId === user.id
      || Boolean(cc)
      || tasks.some(task => task.approverId === user.id)

    if (!isParticipant) {
      throw new ForbiddenException('无权查看该审批')
    }

    // 抄送人打开详情即视为已读，列表未读标记随之消失
    if (cc && cc.isRead !== YesOrNoEnum.YES) {
      cc.isRead = YesOrNoEnum.YES
      await em.flush()
    }

    const approverIds = [
      ...new Set(tasks.map(task => task.approverId)),
    ]
    const originApproverIds = [
      ...new Set(tasks.flatMap(task => task.originApproverId
        ? [
            task.originApproverId,
          ]
        : [])),
    ]
    const userIds = [
      ...new Set([
        ...approverIds,
        ...originApproverIds,
      ]),
    ]
    const approvers = userIds.length > 0
      ? await em.find(SysUserEntity, {
          id: { $in: userIds },
        }, {
          fields: ['id', 'nickName'],
        })
      : []
    const nameMap = new Map(approvers.map(approver => [approver.id, approver.nickName]))
    const logs = await em.find(SysApprovalLogEntity, { instanceId: id }, {
      orderBy: {
        createdAt: 'asc',
      },
    })
    const myTask = tasks.find(task =>
      task.approverId === user.id
      && task.status === ApprovalTaskStatusEnum.PENDING
      && task.nodeOrder === instance.currentNodeOrder) ?? null

    return {
      instance: wrap(instance).toObject(),
      nodes: instance.templateSnapshot.nodes.map((node) => {
        const nodeTasks = tasks.filter(task => task.nodeOrder === node.nodeOrder)

        return {
          nodeOrder: node.nodeOrder,
          nodeName: node.nodeName,
          multiMode: node.multiMode,
          tasks: nodeTasks.map(task => wrap(task).toObject()),
          approverNames: nodeTasks.map(task => nameMap.get(task.approverId) ?? task.approverId),
          originApproverNames: nodeTasks.map(task => task.originApproverId
            ? nameMap.get(task.originApproverId) ?? task.originApproverId
            : ''),
        }
      }),
      logs: logs.map(log => wrap(log).toObject()),
      myTask: myTask
        ? wrap(myTask).toObject()
        : null,
    }
  }

  /**
   * 发起人撤回：只有审批中、且当前节点没人处理过才允许。
   *
   * `client.cancel()` 没有事务参数，业务提交后再调用；失败只记日志（见方案 §9 的运维处理）。
   */
  async cancel(id: string, reason?: string) {
    const user = this.contextService.getCurrentUser()

    const { canceledApprovers, title } = await this.transactionHost.withTransaction(async () => {
      const tx = this.transactionHost.tx
      const instance = await tx.findOne(SysApprovalInstanceEntity, {
        id,
        isDelete: YesOrNoEnum.NO,
      })

      if (!instance) {
        throw new NotFoundException('审批实例不存在')
      }

      if (instance.applicantId !== user.id) {
        throw new ForbiddenException('只有发起人可以撤回')
      }

      if (instance.status !== ApprovalInstanceStatusEnum.PENDING) {
        throw new BadRequestException('只有审批中的实例可以撤回')
      }

      const handled = await tx.count(SysApprovalTaskEntity, {
        instanceId: id,
        nodeOrder: instance.currentNodeOrder,
        status: {
          $in: [
            ApprovalTaskStatusEnum.APPROVED,
            ApprovalTaskStatusEnum.REJECTED,
          ],
        },
      })

      if (handled > 0) {
        throw new BadRequestException('当前节点已有人处理，不能撤回')
      }

      instance.status = ApprovalInstanceStatusEnum.CANCELED
      instance.currentNodeOrder = null
      instance.finishedAt = new Date()

      // 撤回前先捞出待处理任务，事务提交后据此推送待办变更
      const pendingTasks = await tx.find(SysApprovalTaskEntity, {
        instanceId: id,
        status: ApprovalTaskStatusEnum.PENDING,
      })

      await tx.nativeUpdate(SysApprovalTaskEntity, {
        instanceId: id,
        status: ApprovalTaskStatusEnum.PENDING,
      }, {
        status: ApprovalTaskStatusEnum.CANCELED,
      })

      tx.persist(tx.create(SysApprovalLogEntity, {
        instanceId: id,
        operatorId: user.id,
        action: 'CANCEL',
        detail: {
          reason: reason ?? null,
        },
      }))

      return {
        canceledApprovers: pendingTasks.map(task => task.approverId),
        title: instance.title,
      }
    })

    await this.stream.publishTodoChanged(canceledApprovers)
    // 待办已作废，知会当前节点的审批人
    await this.notifier.notifyResult(canceledApprovers, {
      instanceId: id,
      title,
      status: ApprovalInstanceStatusEnum.CANCELED,
      comment: reason,
    })

    try {
      await this.client.cancel(id, reason ?? '发起人撤回')
    }
    catch (error) {
      // 业务已置为 CANCELED，工作流稍后重放 cancel 即可，不阻塞响应；
      // 此时工作流状态保持 running，真实状态以 journal 为准
      this.logger.warn(`撤回工作流失败，可稍后重试：${String(error)}`)

      return { id }
    }

    await this.em.fork().nativeUpdate(SysApprovalInstanceEntity, { id }, {
      workflowStatus: APPROVAL_WORKFLOW_STATUS.cancelled,
    })

    return { id }
  }

  /**
   * 失败工作流一键重试：只处理审批中且工作流真实状态为 failed 的实例。
   *
   * `workflow_status` 只是冗余展示，重试前以 `client.getStatus()` 为准；
   * 重试成功后把冗余状态改回 running，worker 会从 journal 继续执行。
   */
  async retryWorkflow(id: string) {
    const em = this.em.fork()
    const instance = await em.findOne(SysApprovalInstanceEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!instance) {
      throw new NotFoundException('审批实例不存在')
    }

    if (instance.status !== ApprovalInstanceStatusEnum.PENDING) {
      throw new BadRequestException('只有审批中的实例可以重试')
    }

    const status = await this.client.getStatus(id)

    if (!status) {
      throw new BadRequestException('审批工作流实例不存在，无法重试')
    }

    if (status.status !== 'failed') {
      throw new BadRequestException(`当前工作流状态为「${status.status}」，只有失败实例可以重试`)
    }

    try {
      await this.client.retry(id)
    }
    catch (error) {
      throw new BadRequestException(`重试失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }

    instance.workflowStatus = APPROVAL_WORKFLOW_STATUS.running
    this.contextService.bindCurrentUserToEntity(instance, 'update')
    await em.flush()

    return { id, workflowStatus: instance.workflowStatus }
  }

  /** 工作流步骤：读实例当前待处理的节点；已结束（或不存在）返回 null */
  async loadWorkflowState(instanceId: string): Promise<IApprovalWorkflowState | null> {
    const instance = await this.em.fork().findOne(SysApprovalInstanceEntity, { id: instanceId })

    return this.toWorkflowState(instance)
  }

  /**
   * 工作流步骤：按一次决策推进实例。
   *
   * - 幂等：实例已结束、或已推进到别的节点时返回当前状态（不重复推进）；
   * - 或签：任意一人同意即推进，其余待办置 SKIPPED；会签：等所有人同意；
   * - 驳回：实例结束，其余待办置 CANCELED；
   * - 推进到下一节点时按节点规则解析审批人并建任务，解析不到人则抛错（实例 failed，可排查后 retry）。
   */
  async applyDecision(
    current: IApprovalWorkflowState,
    decision: ApprovalDecisionPayload,
  ): Promise<IApprovalWorkflowState | null> {
    const { next, notifyUserIds, todo, result } = await this.em.transactional(async (em): Promise<{
      next: IApprovalWorkflowState | null
      notifyUserIds: string[]
      /** 推进到下一节点时的待办通知 */
      todo: { userIds: string[], title: string, nodeName: string } | null
      /** 实例结束时的结果通知（收件人是发起人） */
      result: { applicantId: string, title: string, status: IApprovalInstanceStatusEnum, comment?: string } | null
    }> => {
      const instance = await em.findOne(SysApprovalInstanceEntity, { id: current.instanceId })

      // 信号已被处理过（或实例被撤回 / 结束）：直接返回当前状态
      if (!instance
        || instance.status !== ApprovalInstanceStatusEnum.PENDING
        || instance.currentNodeOrder !== current.nodeOrder) {
        return {
          next: this.toWorkflowState(instance),
          notifyUserIds: [],
          todo: null,
          result: null,
        }
      }

      if (decision.action === 'REJECTED') {
        instance.status = ApprovalInstanceStatusEnum.REJECTED
        instance.currentNodeOrder = null
        instance.finishedAt = new Date()
        instance.workflowStatus = APPROVAL_WORKFLOW_STATUS.completed

        const canceled = await em.find(SysApprovalTaskEntity, {
          instanceId: instance.id,
          status: ApprovalTaskStatusEnum.PENDING,
        })

        await em.nativeUpdate(SysApprovalTaskEntity, {
          instanceId: instance.id,
          status: ApprovalTaskStatusEnum.PENDING,
        }, {
          status: ApprovalTaskStatusEnum.CANCELED,
        })

        return {
          next: null,
          notifyUserIds: canceled.map(task => task.approverId),
          todo: null,
          result: {
            applicantId: instance.applicantId,
            title: instance.title,
            status: ApprovalInstanceStatusEnum.REJECTED,
            comment: decision.comment,
          },
        }
      }

      const node = instance.templateSnapshot.nodes.find(item => item.nodeOrder === current.nodeOrder)
      const tasks = await em.find(SysApprovalTaskEntity, {
        instanceId: instance.id,
        nodeOrder: current.nodeOrder,
      })
      const pendingTasks = tasks.filter(task => task.status === ApprovalTaskStatusEnum.PENDING)
      const approvedCount = tasks.filter(task => task.status === ApprovalTaskStatusEnum.APPROVED).length
      const nodeFinished = node?.multiMode === 'ALL'
        ? pendingTasks.length === 0
        : approvedCount > 0

      // 会签还没凑齐：继续等同一节点，返回当前状态让工作流再挂起
      if (!nodeFinished) {
        return {
          next: current,
          notifyUserIds: [],
          todo: null,
          result: null,
        }
      }

      // 或签：被跳过的人待办消失，需要推送刷新
      const skippedApproverIds = node?.multiMode === 'ALL'
        ? []
        : pendingTasks.map(task => task.approverId)

      if (node?.multiMode !== 'ALL' && pendingTasks.length > 0) {
        await em.nativeUpdate(SysApprovalTaskEntity, {
          id: {
            $in: pendingTasks.map(task => task.id),
          },
        }, {
          status: ApprovalTaskStatusEnum.SKIPPED,
        })
      }

      const nextNode = instance.templateSnapshot.nodes.find(item => item.nodeOrder > current.nodeOrder)

      if (!nextNode) {
        instance.status = ApprovalInstanceStatusEnum.APPROVED
        instance.currentNodeOrder = null
        instance.finishedAt = new Date()
        instance.workflowStatus = APPROVAL_WORKFLOW_STATUS.completed

        return {
          next: null,
          notifyUserIds: skippedApproverIds,
          todo: null,
          result: {
            applicantId: instance.applicantId,
            title: instance.title,
            status: ApprovalInstanceStatusEnum.APPROVED,
            comment: decision.comment,
          },
        }
      }

      const approverIds = await this.approverService.resolve(nextNode)

      if (approverIds.length === 0) {
        throw new Error(`审批节点「${nextNode.nodeName}」没有可用的审批人，请检查模板配置`)
      }

      // 生效中的委托同样作用于后续节点
      const assignees = await this.delegationService.resolveAssignees(approverIds, em)

      for (const assignee of assignees) {
        em.create(SysApprovalTaskEntity, {
          instanceId: instance.id,
          nodeOrder: nextNode.nodeOrder,
          nodeName: nextNode.nodeName,
          approverId: assignee.approverId,
          originApproverId: assignee.originApproverId,
          status: ApprovalTaskStatusEnum.PENDING,
        })
      }

      const nextNotifyUserIds = assignees.map(assignee => assignee.approverId)

      instance.currentNodeOrder = nextNode.nodeOrder

      return {
        next: {
          instanceId: instance.id,
          nodeOrder: nextNode.nodeOrder,
          nodeName: nextNode.nodeName,
        },
        notifyUserIds: [
          ...skippedApproverIds,
          ...nextNotifyUserIds,
        ],
        todo: {
          userIds: nextNotifyUserIds,
          title: instance.title,
          nodeName: nextNode.nodeName,
        },
        result: null,
      }
    })

    await this.stream.publishTodoChanged(notifyUserIds)

    if (todo) {
      await this.notifier.notifyTodo(todo.userIds, {
        instanceId: current.instanceId,
        title: todo.title,
        nodeName: todo.nodeName,
      })
    }

    if (result) {
      await this.notifier.notifyResult([result.applicantId], {
        instanceId: current.instanceId,
        title: result.title,
        status: result.status,
        comment: result.comment,
      })
    }

    return next
  }

  /** 待办 / 已办共用的任务分页：任务过滤 + 实例信息拼装 */
  private async findTaskPage(dto: FindApprovalTaskPageReqDto, statuses: IApprovalTaskStatusEnum[]) {
    const { page, pageSize, ...rest } = dto
    const user = this.contextService.getCurrentUser()
    const em = this.em.fork()
    const where: FilterQuery<SysApprovalTaskEntity> = {
      approverId: user.id,
      status: {
        $in: statuses,
      },
    }

    if (rest.title || rest.beginTime || rest.endTime) {
      const instances = await em.find(SysApprovalInstanceEntity, {
        isDelete: YesOrNoEnum.NO,
        ...this.titleAndTimeFilter(rest),
      }, {
        fields: ['id'],
      })
      const instanceIds = instances.map(instance => instance.id)

      if (instanceIds.length === 0) {
        return { page, pageSize, total: 0, data: [] }
      }

      where.instanceId = {
        $in: instanceIds,
      }
    }

    const [tasks, total] = await em.findAndCount(SysApprovalTaskEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })
    const instances = tasks.length > 0
      ? await em.find(SysApprovalInstanceEntity, {
          id: {
            $in: [
              ...new Set(tasks.map(task => task.instanceId)),
            ],
          },
        })
      : []
    const instanceMap = new Map(instances.map(instance => [instance.id, instance]))
    const originApproverIds = [
      ...new Set(tasks.flatMap(task => task.originApproverId
        ? [
            task.originApproverId,
          ]
        : [])),
    ]
    const originApprovers = originApproverIds.length > 0
      ? await em.find(SysUserEntity, {
          id: { $in: originApproverIds },
        }, {
          fields: ['id', 'nickName'],
        })
      : []
    const originNameMap = new Map(originApprovers.map(user => [user.id, user.nickName]))
    const data = tasks.flatMap((task) => {
      const instance = instanceMap.get(task.instanceId)

      if (!instance) {
        return []
      }

      return [
        {
          ...wrap(instance).toObject(),
          taskId: task.id,
          taskStatus: task.status,
          taskNodeOrder: task.nodeOrder,
          taskNodeName: task.nodeName,
          taskActedAt: task.actedAt,
          taskOriginApproverName: task.originApproverId
            ? originNameMap.get(task.originApproverId) ?? task.originApproverId
            : null,
        },
      ]
    })

    return { page, pageSize, total, data }
  }

  /** 标题模糊 + 创建时间范围过滤，实例与任务列表共用 */
  private titleAndTimeFilter(rest: { title?: string, beginTime?: string, endTime?: string }) {
    return {
      ...(rest.title
        ? {
            title: {
              $like: `%${rest.title}%`,
            },
          }
        : {}),
      ...(rest.beginTime
        ? {
            createdAt: {
              $gte: dayjs(rest.beginTime).toDate(),
              ...(rest.endTime
                ? {
                    $lte: dayjs(rest.endTime).toDate(),
                  }
                : {}),
            },
          }
        : {}),
    }
  }

  /**
   * 表单值与模板规则的二次校验。
   *
   * 前端由 form-create 做一次校验，这里按规则的 `field` / `title` / `type` / `validate` / `props`
   * 兜底，防止绕过前端提交非法数据；未识别的控件类型只校验必填，保持向后兼容。
   */
  private validateFormData(rules: IApprovalFormRule[], formData: IApprovalFormValue): void {
    const errors: string[] = []

    for (const rule of flattenApprovalRules(rules)) {
      const label = rule.title ?? rule.field ?? '字段'
      const value = formData[rule.field!]

      if (isApprovalValueEmpty(value)) {
        if (isApprovalRuleRequired(rule)) {
          errors.push(`${label}不能为空`)
        }

        continue
      }

      const type = rule.type ?? 'input'
      const options = rule.options ?? []

      if (NUMBER_RULE_TYPES.has(type)) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          errors.push(`${label}必须是数字`)
          continue
        }

        const min = readNumberProp(rule, 'min')
        const max = readNumberProp(rule, 'max')

        if (min !== undefined && value < min) {
          errors.push(`${label}不能小于 ${min}`)
        }
        else if (max !== undefined && value > max) {
          errors.push(`${label}不能大于 ${max}`)
        }
      }
      else if (type === 'upload') {
        // 附件值是文件记录数组；`limit` 为 1 时 form-create 会退回单个记录，这里统一成数组再校验
        const files: unknown[] = Array.isArray(value)
          ? value
          : [value]
        const valid = files.every(item => Boolean(item)
          && typeof item === 'object'
          && typeof (item as { id?: unknown }).id === 'string')

        if (!valid) {
          errors.push(`${label}格式不正确`)
          continue
        }

        const limit = readNumberProp(rule, 'limit')

        if (limit !== undefined && files.length > limit) {
          errors.push(`${label}最多上传 ${limit} 个`)
        }
      }
      else if (ARRAY_RULE_TYPES.has(type)) {
        if (!Array.isArray(value)) {
          errors.push(`${label}格式不正确`)
          continue
        }

        if (options.length > 0 && value.some(item => !options.some(option => String(option.value) === String(item)))) {
          errors.push(`${label}取值不正确`)
        }
      }
      else if (SINGLE_SELECT_RULE_TYPES.has(type)) {
        if (options.length > 0 && !options.some(option => String(option.value) === String(value))) {
          errors.push(`${label}取值不正确`)
        }
      }
      else if (type === 'switch') {
        if (typeof value !== 'boolean') {
          errors.push(`${label}格式不正确`)
        }
      }
      else if (type === 'input' || type === 'textarea' || type === 'password') {
        if (typeof value !== 'string') {
          errors.push(`${label}格式不正确`)
          continue
        }

        const maxlength = readNumberProp(rule, 'maxlength')

        if (maxlength !== undefined && value.length > maxlength) {
          errors.push(`${label}不能超过 ${maxlength} 字`)
        }
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException(errors.join('；'))
    }
  }

  /** 实例 → 工作流状态：只有审批中的实例才有「当前节点」 */
  private toWorkflowState(instance?: SysApprovalInstanceEntity | null): IApprovalWorkflowState | null {
    if (!instance
      || instance.status !== ApprovalInstanceStatusEnum.PENDING
      || instance.currentNodeOrder == null) {
      return null
    }

    const nodeOrder = instance.currentNodeOrder
    const node = instance.templateSnapshot.nodes.find(item => item.nodeOrder === nodeOrder)

    return {
      instanceId: instance.id,
      nodeOrder,
      nodeName: node?.nodeName ?? `节点 ${nodeOrder}`,
    }
  }
}
