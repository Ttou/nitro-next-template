import type { FilterQuery } from '@mikro-orm/mysql'
import type { CreateApprovalTemplateReqDto, FindApprovalTemplatePageReqDto, RemoveReqDto, UpdateApprovalTemplateReqDto } from '~shared/dtos'
import type { IApprovalFormRule, IApprovalNodeCondition, IApprovalNodeSnapshot } from '~shared/types'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysApprovalTemplateEntity, SysApprovalTemplateNodeEntity, SysUserEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { ApprovalApproverTypeEnum, ApprovalConditionOperatorEnum, ApprovalMultiModeEnum, YesOrNoEnum } from '~shared/enums'
import { flattenApprovalRules } from '~shared/utils'
import { ApprovalApproverService } from '../approver.service'
import { ApprovalPeriodicService } from '../periodic/periodic.service'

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

    return { page, pageSize, data, total }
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
    const nodes = await this.prepareNodes(dto)
    const ccUserIds = await this.prepareCcUserIds(dto.ccUserIds)
    const periodic = await this.preparePeriodic(dto, nodes)

    const result = await this.em.transactional(async (em) => {
      const oldRecord = await em.findOne(SysApprovalTemplateEntity, { templateKey: dto.templateKey })

      if (oldRecord) {
        throw new BadRequestException('模板标识已存在')
      }

      const template = em.create(SysApprovalTemplateEntity, {
        templateKey: dto.templateKey,
        templateName: dto.templateName,
        category: dto.category,
        icon: dto.icon ?? null,
        formSchema: dto.formSchema,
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
          ...node,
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
    const nodes = await this.prepareNodes(dto)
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
          ...node,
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

  /** 删除模板：软删除模板与节点，在途实例使用快照不受影响 */
  async remove(dto: RemoveReqDto) {
    const result = await this.em.transactional(async (em) => {
      const count = await em.nativeUpdate(SysApprovalTemplateEntity, {
        id: { $in: dto.ids },
        isDelete: YesOrNoEnum.NO,
      }, {
        isDelete: YesOrNoEnum.YES,
      })

      if (count === 0) {
        throw new NotFoundException('审批模板不存在')
      }

      return { count }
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

  /**
   * 校验并规范化节点：序号从 1 连续递增、审批人类型当前可用、且能解析到至少一个审批人。
   *
   * 保存时就把「解析不到人」挡掉，避免生成无人可审的实例。
   */
  private async prepareNodes(dto: CreateApprovalTemplateReqDto): Promise<IApprovalNodeSnapshot[]> {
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
      if (node.approverType === ApprovalApproverTypeEnum.DEPT_LEADER) {
        throw new BadRequestException(`节点「${node.nodeName}」暂不支持「部门主管审批」，请改用指定用户或指定角色`)
      }

      const isSelfSelect = node.approverType === ApprovalApproverTypeEnum.SELF_SELECT
      const snapshot: IApprovalNodeSnapshot = {
        nodeOrder: node.nodeOrder,
        nodeName: node.nodeName,
        approverType: node.approverType,
        // 发起人自选的审批人在提交时确定，模板上不存固定值
        approverValues: isSelfSelect
          ? []
          : node.approverValues ?? [],
        multiMode: node.multiMode ?? ApprovalMultiModeEnum.ANY,
        condition: node.condition
          ? this.normalizeCondition(node.condition, node.nodeName, formFields)
          : null,
      }

      if (isSelfSelect) {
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
    condition: NonNullable<CreateApprovalTemplateReqDto['nodes'][number]['condition']>,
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
