import type { FilterQuery } from '@mikro-orm/mysql'
import type { ApprovalCandidateQueryReqDto, CreateApprovalDelegationReqDto, FindApprovalDelegationPageReqDto, UpdateApprovalDelegationReqDto } from '~shared/dtos'
import type { IApprovalDelegationStatusEnum } from '~shared/enums'
import { LockMode, wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { SysApprovalDelegationEntity, SysUserEntity } from '~db/entities'
import { ContextService } from '~server/modules/context'
import { ApprovalDelegationStatusEnum, YesOrNoEnum } from '~shared/enums'
import { ApprovalCandidateService } from '../candidate.service'

/** 委托改派后的任务归属：originApproverId 为空表示按模板规则直接分配 */
export interface IApprovalTaskAssignee {
  approverId: string
  originApproverId: string | null
}

/**
 * 审批委托服务：维护委托规则，并在生成审批任务时把生效规则落到任务归属上。
 *
 * 委托只影响生效后新产生的任务（提交 / 节点推进 / 周期发起），已有待办仍可通过「转交」处理；
 * 规则被停用、代理人停用或不在生效时间内时自动失效，任务回落到原审批人。
 */
@Injectable()
export class ApprovalDelegationService {
  constructor(
    private readonly em: EntityManager,
    private readonly contextService: ContextService,
    private readonly candidateService: ApprovalCandidateService,
  ) {}

  /** 我的委托规则分页：委托人固定为当前用户 */
  async findPage(dto: FindApprovalDelegationPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const user = this.contextService.getCurrentUser()
    const where: FilterQuery<SysApprovalDelegationEntity> = {
      delegatorId: user.id,
      ...(rest.isAvailable
        ? {
            isAvailable: rest.isAvailable,
          }
        : {}),
    }
    const em = this.em.fork()
    const [rows, total] = await em.findAndCount(SysApprovalDelegationEntity, where, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: {
        createdAt: 'desc',
      },
    })
    const nameMap = await this.findUserNames(em, rows.map(row => row.delegateId))
    const now = new Date()
    const data = rows.map(row => ({
      ...wrap(row).toObject(),
      delegateName: nameMap.get(row.delegateId) ?? row.delegateId,
      status: this.statusOf(row, now),
    }))

    return { page, pageSize, data, total }
  }

  /** 代理人候选人：统一候选服务，已排除当前用户 */
  async findCandidates(query?: ApprovalCandidateQueryReqDto) {
    return await this.candidateService.findCandidates(query)
  }

  async create(dto: CreateApprovalDelegationReqDto) {
    const user = this.contextService.getCurrentUser()
    const { beginTime, endTime } = this.parseTimeRange(dto)

    const id = await this.em.transactional(async (em) => {
      // 锁住委托人这一行，串行化同一用户的委托创建，避免并发请求同时通过重叠校验
      await this.lockDelegator(em, user.id)
      await this.assertDelegate(dto.delegateId, user.id, em)
      await this.assertNoOverlap(user.id, beginTime, endTime, undefined, em)

      const record = em.create(SysApprovalDelegationEntity, {
        delegatorId: user.id,
        delegateId: dto.delegateId,
        beginTime,
        endTime,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        remark: dto.remark ?? null,
      })
      this.contextService.bindCurrentUserToEntity(record, 'create')

      await em.persist(record).flush()

      return record.id
    })

    return { id }
  }

  async update(dto: UpdateApprovalDelegationReqDto) {
    const user = this.contextService.getCurrentUser()

    const id = await this.em.transactional(async (em) => {
      await this.lockDelegator(em, user.id)

      const record = await em.findOne(SysApprovalDelegationEntity, {
        id: dto.id,
        delegatorId: user.id,
      })

      if (!record) {
        throw new NotFoundException('委托规则不存在')
      }

      const { beginTime, endTime } = this.parseTimeRange(dto)
      await this.assertDelegate(dto.delegateId, user.id, em)
      await this.assertNoOverlap(user.id, beginTime, endTime, record.id, em)

      record.delegateId = dto.delegateId
      record.beginTime = beginTime
      record.endTime = endTime
      record.isAvailable = dto.isAvailable ?? record.isAvailable
      record.remark = dto.remark ?? null
      this.contextService.bindCurrentUserToEntity(record, 'update')

      await em.flush()

      return record.id
    })

    return { id }
  }

  /** 删除自己的委托规则：直接物理删除，任务上只留 `origin_approver_id` 快照 */
  async remove(ids: string[]) {
    const user = this.contextService.getCurrentUser()

    if (ids.length > 0) {
      await this.em.fork().nativeDelete(SysApprovalDelegationEntity, {
        id: { $in: ids },
        delegatorId: user.id,
      })
    }
  }

  /** 启停用：启用前重新校验时间段，避免与已有生效规则重叠 */
  async toggleAvailable(id: string) {
    const user = this.contextService.getCurrentUser()

    const result = await this.em.transactional(async (em) => {
      await this.lockDelegator(em, user.id)

      const record = await em.findOne(SysApprovalDelegationEntity, {
        id,
        delegatorId: user.id,
      })

      if (!record) {
        throw new NotFoundException('委托规则不存在')
      }

      const enabled = record.isAvailable !== YesOrNoEnum.YES

      if (enabled) {
        await this.assertNoOverlap(user.id, record.beginTime, record.endTime, record.id, em)
      }

      record.isAvailable = enabled
        ? YesOrNoEnum.YES
        : YesOrNoEnum.NO
      this.contextService.bindCurrentUserToEntity(record, 'update')

      await em.flush()

      return { id, isAvailable: record.isAvailable }
    })

    return result
  }

  /**
   * 把审批人列表转换成实际任务归属。
   *
   * 生效中的委托规则会替换 `approverId` 并记录原审批人；代理人停用或已在本节点时跳过替换，
   * 保证同一用户在同一节点只有一条任务。
   */
  async resolveAssignees(approverIds: string[], em?: EntityManager): Promise<IApprovalTaskAssignee[]> {
    const ids = [
      ...new Set(approverIds.filter(Boolean)),
    ]

    if (ids.length === 0) {
      return []
    }

    const manager = em ?? this.em.fork()
    const now = new Date()
    const rules = await manager.find(SysApprovalDelegationEntity, {
      delegatorId: { $in: ids },
      isAvailable: YesOrNoEnum.YES,
      beginTime: { $lte: now },
      endTime: { $gte: now },
    }, {
      orderBy: {
        endTime: 'asc',
      },
    })

    if (rules.length === 0) {
      return ids.map(id => ({
        approverId: id,
        originApproverId: null,
      }))
    }

    const delegates = await manager.find(SysUserEntity, {
      id: {
        $in: [
          ...new Set(rules.map(rule => rule.delegateId)),
        ],
      },
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    }, {
      fields: ['id'],
    })
    const availableDelegateIds = new Set(delegates.map(user => user.id))
    const delegateMap = new Map<string, string>()

    for (const rule of rules) {
      if (availableDelegateIds.has(rule.delegateId) && !delegateMap.has(rule.delegatorId)) {
        delegateMap.set(rule.delegatorId, rule.delegateId)
      }
    }

    const seen = new Set<string>()
    const assignees: IApprovalTaskAssignee[] = []

    for (const id of ids) {
      const delegateId = delegateMap.get(id)

      if (delegateId && !seen.has(delegateId)) {
        seen.add(delegateId)
        assignees.push({
          approverId: delegateId,
          originApproverId: id,
        })
        continue
      }

      // 本人已被前面的委托占用（例如代理人同时是节点审批人）时不重复建任务
      if (seen.has(id)) {
        continue
      }

      seen.add(id)
      assignees.push({
        approverId: id,
        originApproverId: null,
      })
    }

    return assignees
  }

  /** 起止时间解析与基础校验 */
  private parseTimeRange(dto: { beginTime: string, endTime: string }) {
    const beginTime = new Date(dto.beginTime)
    const endTime = new Date(dto.endTime)

    if (Number.isNaN(beginTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException('委托时间格式不正确')
    }

    if (endTime.getTime() <= beginTime.getTime()) {
      throw new BadRequestException('委托结束时间必须晚于开始时间')
    }

    return { beginTime, endTime }
  }

  /** 锁住委托人行：同一用户的委托创建 / 编辑 / 启停用串行执行，消除重叠校验的并发窗口 */
  private async lockDelegator(em: EntityManager, userId: string) {
    await em.findOne(SysUserEntity, {
      id: userId,
    }, {
      fields: ['id'],
      lockMode: LockMode.PESSIMISTIC_WRITE,
    })
  }

  /** 代理人必须存在、可用，且不能委托给自己 */
  private async assertDelegate(delegateId: string, delegatorId: string, em: EntityManager) {
    if (delegateId === delegatorId) {
      throw new BadRequestException('不能委托给自己')
    }

    const delegate = await em.findOne(SysUserEntity, {
      id: delegateId,
      isAvailable: YesOrNoEnum.YES,
      isDelete: YesOrNoEnum.NO,
    })

    if (!delegate) {
      throw new BadRequestException('代理人不存在或已停用')
    }
  }

  /** 同一委托人的启用规则不允许时间重叠，避免同一待办落到多个代理人 */
  private async assertNoOverlap(
    delegatorId: string,
    beginTime: Date,
    endTime: Date,
    excludeId: string | undefined,
    em: EntityManager,
  ) {
    const count = await em.count(SysApprovalDelegationEntity, {
      delegatorId,
      isAvailable: YesOrNoEnum.YES,
      beginTime: { $lt: endTime },
      endTime: { $gt: beginTime },
      ...(excludeId
        ? {
            id: { $ne: excludeId },
          }
        : {}),
    })

    if (count > 0) {
      throw new BadRequestException('该时间段已有生效中的委托规则，请调整时间或先停用原规则')
    }
  }

  private async findUserNames(em: EntityManager, userIds: string[]) {
    const ids = [
      ...new Set(userIds.filter(Boolean)),
    ]

    if (ids.length === 0) {
      return new Map<string, string>()
    }

    const users = await em.find(SysUserEntity, {
      id: { $in: ids },
    }, {
      fields: ['id', 'nickName'],
    })

    return new Map(users.map(user => [user.id, user.nickName]))
  }

  /** 规则状态由启用开关与起止时间实时计算 */
  private statusOf(
    record: Pick<SysApprovalDelegationEntity, 'isAvailable' | 'beginTime' | 'endTime'>,
    now: Date,
  ): IApprovalDelegationStatusEnum {
    if (record.isAvailable !== YesOrNoEnum.YES) {
      return ApprovalDelegationStatusEnum.DISABLED
    }

    if (now < record.beginTime) {
      return ApprovalDelegationStatusEnum.NOT_STARTED
    }

    if (now > record.endTime) {
      return ApprovalDelegationStatusEnum.EXPIRED
    }

    return ApprovalDelegationStatusEnum.ACTIVE
  }
}
