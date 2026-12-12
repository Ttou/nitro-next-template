import type { FilterQuery } from '@mikro-orm/mysql'
import type { ApprovalNodeConditionReqDto, CreateApprovalTemplateReqDto, FindApprovalTemplatePageReqDto, RemoveReqDto, UpdateApprovalTemplateReqDto } from '~shared/dtos'
import type { IApprovalFlowGraph, IApprovalFormRule, IApprovalNodeCondition, IApprovalNodeSnapshot } from '~shared/types'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysApprovalTemplateEntity, SysApprovalTemplateNodeEntity, SysUserEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum, YesOrNoEnum } from '~shared/enums'
import { flattenApprovalRules } from '~shared/utils'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalPeriodicService } from '../periodic/periodic.service'
import { normalizeFlowGraphToNodeInputs } from './flow-graph.validator'

/** 表单规则最大序列化体积：防止超大设计器 JSON 写入数据库 */
const MAX_FORM_SCHEMA_BYTES = 200_000
/** 流程图最大序列化体积：与节点表同量级，防止脏数据撑大行记录 */
const MAX_FLOW_GRAPH_BYTES = 200_000
/** 单个节点条件最多比较值数量 */
const MAX_CONDITION_VALUES = 50

/**
 * 审批模板服务：模板与节点一起维护，修改即 version + 1。
 *
 * 节点是模板的一部分，保存时整组替换；在途实例使用提交时的快照，不受影响。
 */
@Injectable()
export class ApprovalTemplateService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
    private readonly approverService: ApprovalApproverService,
    private readonly periodicService: ApprovalPeriodicService,
  ) {}

  /** 分页查询模板（不含节点） */
  async findPage(dto: FindApprovalTemplatePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where: FilterQuery<SysApprovalTemplateEntity> = {
      isDelete: YesOrNoEnum.NO,
      ...(rest.templateName
        ? {
            templateName: {
              $like: `%${rest.templateName}%`,
            },
          }
        : {}),
      ...(rest.templateKey
        ? {
            templateKey: {
              $like: `%${rest.templateKey}%`,
            },
          }
        : {}),
      ...(rest.category
        ? {
            category: rest.category,
          }
        : {}),
    }

    const [data, total] = await this.em.fork().findAndCount(SysApprovalTemplateEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })

    return {
      page,
      pageSize,
      total,
      data: data.map(template => ({
        id: template.id,
        templateKey: template.templateKey,
        templateName: template.templateName,
        category: template.category,
        icon: template.icon ?? null,
        version: template.version,
        isAvailable: template.isAvailable,
        remark: template.remark ?? null,
        createdAt: template.createdAt,
        updatedAt: template.updatedAt,
      })),
    }
  }

  /** 发起点可选模板：只返回启用中的 */
  async findAvailableList() {
    return await this.em.fork().find(SysApprovalTemplateEntity, {
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      orderBy: {
        createdAt: 'asc',
      },
    })
  }

  /** 模板详情：模板 + 节点 */
  async findDetail(id: string) {
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template) {
      throw new NotFoundException('审批模板不存在')
    }

    const nodes = await em.find(SysApprovalTemplateNodeEntity, { templateId: id }, {
      orderBy: {
        nodeOrder: 'asc',
      },
    })

    return {
      ...wrap(template).toObject(),
      nodes: nodes.map(node => wrap(node).toObject()),
    }
  }

  /** 新建模板：模板与节点同一事务写入 */
  async create(dto: CreateApprovalTemplateReqDto) {
    this.assertFormSchemaSize(dto.formSchema)
    this.assertFlowGraphSize(dto.flowGraph)
    const nodes = await this.prepareNodes({
      ...dto,
      nodes: this.resolveNodeInputs(dto),
    })
    const ccUserIds = await this.prepareCcUserIds(dto.ccUserIds)
    const periodic = await this.preparePeriodic(dto, nodes)

    const result = await this.em.transactional(async (em) => {
      const oldRecord = await em.findOne(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        isDelete: YesOrNoEnum.NO,
      })

      if (oldRecord) {
        throw new BadRequestException('模板标识已存在')
      }

      const template = em.create(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        templateName: dto.templateName,
        category: dto.category,
        icon: dto.icon ?? null,
        formSchema: dto.formSchema,
        flowGraph: dto.flowGraph ?? null,
        ccUserIds,
        remark: dto.remark ?? null,
        ...periodic,
        isAvailable: dto.isAvailable === false
          ? YesOrNoEnum.NO
          : YesOrNoEnum.YES,
      })
      this.contextService.bindCurrentUserToEntity(template, 'create')

      em.persist(template)
      await em.flush()

      for (const node of nodes) {
        const record = em.create(SysApprovalTemplateNodeEntity, {
          templateId: template.id,
          nodeOrder: node.nodeOrder,
          nodeName: node.nodeName,
          approverType: node.approverType,
          approverValues: node.approverValues,
          multiMode: node.multiMode,
          allowTransfer: node.allowTransfer === false
            ? YesOrNoEnum.NO
            : YesOrNoEnum.YES,
          condition: node.condition ?? null,
        })
        this.contextService.bindCurrentUserToEntity(record, 'create')
        em.persist(record)
      }

      await em.flush()

      return { id: template.id }
    })

    await this.periodicService.syncSchedule(result.id)

    return result
  }

  /** 修改模板：字段更新、version + 1、节点整组替换 */
  async update(dto: UpdateApprovalTemplateReqDto) {
    this.assertFormSchemaSize(dto.formSchema)
    this.assertFlowGraphSize(dto.flowGraph)
    const nodes = await this.prepareNodes({
      ...dto,
      nodes: this.resolveNodeInputs(dto),
    })
    const ccUserIds = await this.prepareCcUserIds(dto.ccUserIds)
    const periodic = await this.preparePeriodic(dto, nodes)

    const result = await this.em.transactional(async (em) => {
      const template = await em.findOne(SysApprovalTemplateEntity, {
        id: dto.id,
        isDelete: YesOrNoEnum.NO,
      })

      if (!template) {
        throw new NotFoundException('审批模板不存在')
      }

      const duplicate = await em.findOne(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        id: { $ne: dto.id },
        isDelete: YesOrNoEnum.NO,
      })

      if (duplicate) {
        throw new BadRequestException('模板标识已存在')
      }

      wrap(template).assign({
        templateKey: dto.templateKey,
        templateName: dto.templateName,
        category: dto.category,
        icon: dto.icon ?? null,
        formSchema: dto.formSchema,
        flowGraph: dto.flowGraph ?? null,
        ccUserIds,
        remark: dto.remark ?? null,
        ...periodic,
        version: template.version + 1,
        isAvailable: dto.isAvailable === false
          ? YesOrNoEnum.NO
          : YesOrNoEnum.YES,
      })
      this.contextService.bindCurrentUserToEntity(template, 'update')

      await em.nativeDelete(SysApprovalTemplateNodeEntity, { templateId: template.id })

      for (const node of nodes) {
        const record = em.create(SysApprovalTemplateNodeEntity, {
          templateId: template.id,
          nodeOrder: node.nodeOrder,
          nodeName: node.nodeName,
          approverType: node.approverType,
          approverValues: node.approverValues,
          multiMode: node.multiMode,
          allowTransfer: node.allowTransfer === false
            ? YesOrNoEnum.NO
            : YesOrNoEnum.YES,
          condition: node.condition ?? null,
        })
        this.contextService.bindCurrentUserToEntity(record, 'create')
        em.persist(record)
      }

      await em.flush()

      return { id: template.id }
    })

    await this.periodicService.syncSchedule(result.id)

    return result
  }

  /**
   * 删除模板：软删除前把 templateKey 改名，释放原标识给后续新建模板复用。
   *
   * 在途实例使用提交时的快照，不受模板删除影响。
   */
  async remove(dto: RemoveReqDto) {
    const result = await this.em.transactional(async (em) => {
      const templates = await em.find(SysApprovalTemplateEntity, {
        id: { $in: dto.ids },
        isDelete: YesOrNoEnum.NO,
      })

      if (templates.length === 0) {
        throw new NotFoundException('审批模板不存在')
      }

      for (const template of templates) {
        template.templateKey = `del:${template.id}`.slice(0, 64)
        template.isDelete = YesOrNoEnum.YES
        this.contextService.bindCurrentUserToEntity(template, 'update')
      }

      await em.flush()

      return { count: templates.length }
    })

    await Promise.all(dto.ids.map(id => this.periodicService.removeSchedule(id)))

    return result
  }

  /** 启用 / 停用模板：停用后不能发起，在途实例不受影响 */
  async toggleAvailable(id: string) {
    const em = this.em.fork()
    const template = await em.findOne(SysApprovalTemplateEntity, {
      id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!template) {
      throw new NotFoundException('审批模板不存在')
    }

    template.isAvailable = template.isAvailable === YesOrNoEnum.YES
      ? YesOrNoEnum.NO
      : YesOrNoEnum.YES
    this.contextService.bindCurrentUserToEntity(template, 'update')
    await em.persist(template).flush()

    await this.periodicService.syncSchedule(id)

    return { id, isAvailable: template.isAvailable }
  }

  /** 表单规则序列化体积校验，避免超大 JSON 写入数据库 */
  private assertFormSchemaSize(schema: IApprovalFormRule[]) {
    if (JSON.stringify(schema).length > MAX_FORM_SCHEMA_BYTES) {
      throw new BadRequestException('表单规则过大，请精简后再保存')
    }
  }

  /** 流程图序列化体积校验：节点位置与配置都会写入 JSON */
  private assertFlowGraphSize(graph?: IApprovalFlowGraph) {
    if (graph && JSON.stringify(graph).length > MAX_FLOW_GRAPH_BYTES) {
      throw new BadRequestException('流程图过大，请精简节点后再保存')
    }
  }

  /**
   * 取出本次要保存的节点：优先从流程图归一化，旧客户端仍可直接传 node 列表。
   */
  private resolveNodeInputs(
    dto: CreateApprovalTemplateReqDto | UpdateApprovalTemplateReqDto,
  ): NonNullable<CreateApprovalTemplateReqDto['nodes']> {
    if (dto.flowGraph) {
      return normalizeFlowGraphToNodeInputs(dto.flowGraph, dto.formSchema)
    }

    if (!dto.nodes || dto.nodes.length === 0) {
      throw new BadRequestException('请至少配置一个审批节点')
    }

    return dto.nodes
  }

  /**
   * 校验并规范化节点：序号从 1 连续递增、审批人类型当前可用、且能解析到至少一个审批人。
   *
   * 保存时就把「解析不到人」挡掉，避免生成无人可审的实例。
   */
  private async prepareNodes(
    dto: CreateApprovalTemplateReqDto & {
      nodes: NonNullable<CreateApprovalTemplateReqDto['nodes']>
    },
  ): Promise<IApprovalNodeSnapshot[]> {
    const sorted = [...dto.nodes].sort((a, b) => a.nodeOrder - b.nodeOrder)

    sorted.forEach((node, index) => {
      if (node.nodeOrder !== index + 1) {
        throw new BadRequestException('节点序号必须从 1 开始连续递增')
      }
    })

    // 条件只能引用模板表单里的字段
    const formFields = new Map(flattenApprovalRules(dto.formSchema).map(rule => [rule.field!, rule]))
    const nodes: IApprovalNodeSnapshot[] = []

    for (const node of sorted) {
      // 发起人自选 / 部门主管都在提交时解析，模板上不存固定审批人
      const isAutoResolved = node.approverType === ApprovalApproverTypeEnum.SELF_SELECT
        || node.approverType === ApprovalApproverTypeEnum.DEPT_LEADER
      const snapshot: IApprovalNodeSnapshot = {
        nodeOrder: node.nodeOrder,
        nodeName: node.nodeName,
        approverType: node.approverType,
        approverValues: isAutoResolved
          ? []
          : node.approverValues ?? [],
        multiMode: node.multiMode ?? ApprovalMultiModeEnum.ANY,
        allowTransfer: node.allowTransfer ?? true,
        condition: node.condition
          ? this.normalizeCondition(node.condition, node.nodeName, formFields)
          : null,
      }

      if (isAutoResolved) {
        nodes.push(snapshot)
        continue
      }

      if (snapshot.approverValues.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」需要选择审批人`)
      }

      const approvers = await this.approverService.resolve(snapshot)

      if (approvers.length === 0) {
        throw new BadRequestException(`节点「${node.nodeName}」没有可用的审批人`)
      }

      nodes.push(snapshot)
    }

    return nodes
  }

  /**
   * 校验周期性发起配置：启用时必须有合法 cron 与可用发起人。
   *
   * 自动生成的表单值为空，发起人自选节点无法选人，保存时直接拦截。
   */
  private async preparePeriodic(dto: CreateApprovalTemplateReqDto, nodes: IApprovalNodeSnapshot[]) {
    if (!dto.periodicEnabled) {
      return {
        periodicEnabled: YesOrNoEnum.NO,
        periodicCron: null,
        periodicApplicantId: null,
      }
    }

    const cron = dto.periodicCron?.trim()

    if (!cron) {
      throw new BadRequestException('启用周期性发起时必须填写 cron 表达式')
    }

    if (!dto.periodicApplicantId) {
      throw new BadRequestException('启用周期性发起时必须选择发起人')
    }

    await this.periodicService.validateCron(cron)

    const applicant = await this.em.fork().findOne(SysUserEntity, {
      id: dto.periodicApplicantId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!applicant) {
      throw new BadRequestException('周期性发起人不存在或已停用')
    }

    if (nodes.some(node => node.approverType === ApprovalApproverTypeEnum.SELF_SELECT)) {
      throw new BadRequestException('含「发起人自选」节点的模板不支持周期性发起')
    }

    return {
      periodicEnabled: YesOrNoEnum.YES,
      periodicCron: cron,
      periodicApplicantId: dto.periodicApplicantId,
    }
  }

  /**
   * 校验并规范化节点条件：字段必须存在于表单，值按运算符要求校验。
   *
   * 比较值统一存字符串；in / notIn 存数组；empty / notEmpty 不存值。
   */
  private normalizeCondition(
    condition: ApprovalNodeConditionReqDto,
    nodeName: string,
    formFields: Map<string, IApprovalFormRule>,
  ): IApprovalNodeCondition {
    if (!formFields.has(condition.field)) {
      throw new BadRequestException(`节点「${nodeName}」的条件字段「${condition.field}」不在表单中`)
    }

    const values = (Array.isArray(condition.value)
      ? condition.value
      : condition.value === undefined
        ? []
        : [condition.value])
      .filter(item => item !== undefined && item !== null && item !== '')

    if (values.length > MAX_CONDITION_VALUES) {
      throw new BadRequestException(`节点「${nodeName}」的条件比较值不能超过 ${MAX_CONDITION_VALUES} 个`)
    }

    if (condition.operator === ApprovalConditionOperatorEnum.IN
      || condition.operator === ApprovalConditionOperatorEnum.NOT_IN) {
      if (values.length === 0) {
        throw new BadRequestException(`节点「${nodeName}」的「属于 / 不属于」条件需要填写比较值`)
      }

      return {
        field: condition.field,
        operator: condition.operator,
        value: values,
      }
    }

    if (condition.operator === ApprovalConditionOperatorEnum.EMPTY
      || condition.operator === ApprovalConditionOperatorEnum.NOT_EMPTY) {
      return {
        field: condition.field,
        operator: condition.operator,
      }
    }

    const value = values[0]

    if (value === undefined) {
      throw new BadRequestException(`节点「${nodeName}」的条件需要填写比较值`)
    }

    const numericOperators: string[] = [
      ApprovalConditionOperatorEnum.GT,
      ApprovalConditionOperatorEnum.GTE,
      ApprovalConditionOperatorEnum.LT,
      ApprovalConditionOperatorEnum.LTE,
    ]

    if (numericOperators.includes(condition.operator) && !Number.isFinite(Number(value))) {
      throw new BadRequestException(`节点「${nodeName}」的条件比较值必须是数字`)
    }

    return {
      field: condition.field,
      operator: condition.operator,
      value,
    }
  }

  /**
   * 校验抄送人：去重后逐个确认用户存在，避免发起时展开出空抄送。
   *
   * 抄送只做知会，不参与节点解析，因此不要求是审批人。
   */
  private async prepareCcUserIds(ids?: string[]): Promise<string[]> {
    const unique = [
      ...new Set((ids ?? []).filter(Boolean)),
    ]

    if (unique.length === 0) {
      return []
    }

    const users = await this.em.fork().find(SysUserEntity, {
      id: { $in: unique },
    }, {
      fields: ['id'],
    })

    if (users.length !== unique.length) {
      throw new BadRequestException('抄送人不存在')
    }

    return unique
  }
}
