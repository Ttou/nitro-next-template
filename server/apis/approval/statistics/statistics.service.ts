import type { FilterQuery } from '@mikro-orm/mysql'
import type { FindApprovalStatisticsReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysApprovalInstanceEntity, SysApprovalTaskEntity } from '~db/entities'
import { ApprovalInstanceStatusEnum, ApprovalTaskStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 统计只需要实例上的这几个字段，用 Pick 收口，避免把整行实体传给辅助方法 */
type StatisticsInstance = Pick<SysApprovalInstanceEntity, 'id' | 'templateId' | 'status' | 'submittedAt' | 'finishedAt' | 'templateSnapshot'>
type StatisticsTask = Pick<SysApprovalTaskEntity, 'instanceId' | 'nodeOrder' | 'nodeName' | 'createdAt' | 'actedAt'>

/** 两个时间点相差的小时数，保留一位小数 */
function roundHours(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 3_600_000 * 10) / 10
}

/** 平均值，保留一位小数 */
function average(values: number[]) {
  if (values.length === 0) {
    return 0
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10
}

/** 已结束的实例：通过 / 驳回的办结时长才有参考意义 */
function isFinished(status: string) {
  return status === ApprovalInstanceStatusEnum.APPROVED
    || status === ApprovalInstanceStatusEnum.REJECTED
}

/**
 * 审批效率统计：按提交时间范围汇总实例与任务的处理量、通过率与平均耗时。
 *
 * 统计直接读业务表（`sys_approval_instance` / `sys_approval_task`），不读工作流 journal：
 * 业务表才是审批状态与处理时间的事实来源。
 */
@Injectable()
export class ApprovalStatisticsService {
  constructor(private readonly em: EntityManager) {}

  async summary(dto: FindApprovalStatisticsReqDto) {
    const em = this.em.fork()
    const where: FilterQuery<SysApprovalInstanceEntity> = {
      isDelete: YesOrNoEnum.NO,
    }

    if (dto.beginTime || dto.endTime) {
      where.submittedAt = {
        ...(dto.beginTime
          ? {
              $gte: new Date(dto.beginTime),
            }
          : {}),
        ...(dto.endTime
          ? {
              $lte: new Date(dto.endTime),
            }
          : {}),
      }
    }

    const instances = await em.find(SysApprovalInstanceEntity, where, {
      fields: [
        'id',
        'templateId',
        'status',
        'submittedAt',
        'finishedAt',
        'templateSnapshot',
      ],
    })
    const summary = this.buildSummary(instances)
    const byTemplate = this.buildByTemplate(instances)

    if (instances.length === 0) {
      return {
        summary,
        byTemplate,
        byNode: [],
      }
    }

    const tasks = await em.find(SysApprovalTaskEntity, {
      instanceId: {
        $in: instances.map(instance => instance.id),
      },
      status: {
        $in: [
          ApprovalTaskStatusEnum.APPROVED,
          ApprovalTaskStatusEnum.REJECTED,
        ],
      },
      actedAt: {
        $ne: null,
      },
    })

    return {
      summary,
      byTemplate,
      byNode: this.buildByNode(instances, tasks),
    }
  }

  private buildSummary(instances: StatisticsInstance[]) {
    let approved = 0
    let rejected = 0
    let pending = 0
    let canceled = 0
    const durations: number[] = []

    for (const instance of instances) {
      switch (instance.status) {
        case ApprovalInstanceStatusEnum.APPROVED:
          approved += 1
          break
        case ApprovalInstanceStatusEnum.REJECTED:
          rejected += 1
          break
        case ApprovalInstanceStatusEnum.PENDING:
          pending += 1
          break
        default:
          canceled += 1
      }

      if (isFinished(instance.status) && instance.finishedAt) {
        durations.push(roundHours(instance.submittedAt, instance.finishedAt))
      }
    }

    const resolved = approved + rejected

    return {
      total: instances.length,
      approved,
      rejected,
      pending,
      canceled,
      approvalRate: resolved === 0
        ? 0
        : Math.round(approved / resolved * 1000) / 10,
      avgDurationHours: average(durations),
    }
  }

  private buildByTemplate(instances: StatisticsInstance[]) {
    interface TemplateBucket {
      templateId: string
      templateName: string
      total: number
      approved: number
      rejected: number
      pending: number
      canceled: number
      durations: number[]
    }

    const buckets = new Map<string, TemplateBucket>()

    for (const instance of instances) {
      let bucket = buckets.get(instance.templateId)

      if (!bucket) {
        bucket = {
          templateId: instance.templateId,
          templateName: instance.templateSnapshot.templateName,
          total: 0,
          approved: 0,
          rejected: 0,
          pending: 0,
          canceled: 0,
          durations: [],
        }
        buckets.set(instance.templateId, bucket)
      }

      bucket.total += 1

      switch (instance.status) {
        case ApprovalInstanceStatusEnum.APPROVED:
          bucket.approved += 1
          break
        case ApprovalInstanceStatusEnum.REJECTED:
          bucket.rejected += 1
          break
        case ApprovalInstanceStatusEnum.PENDING:
          bucket.pending += 1
          break
        default:
          bucket.canceled += 1
      }

      if (isFinished(instance.status) && instance.finishedAt) {
        bucket.durations.push(roundHours(instance.submittedAt, instance.finishedAt))
      }
    }

    return [
      ...buckets.values(),
    ]
      .map(bucket => ({
        templateId: bucket.templateId,
        templateName: bucket.templateName,
        total: bucket.total,
        approved: bucket.approved,
        rejected: bucket.rejected,
        pending: bucket.pending,
        canceled: bucket.canceled,
        avgDurationHours: average(bucket.durations),
      }))
      .sort((left, right) => right.total - left.total)
  }

  private buildByNode(instances: StatisticsInstance[], tasks: StatisticsTask[]) {
    interface NodeBucket {
      templateId: string
      templateName: string
      nodeOrder: number
      nodeName: string
      handledCount: number
      durations: number[]
    }

    const instanceMap = new Map(instances.map(instance => [instance.id, instance]))
    const buckets = new Map<string, NodeBucket>()

    for (const task of tasks) {
      const instance = instanceMap.get(task.instanceId)

      if (!instance || !task.actedAt) {
        continue
      }

      const key = `${instance.templateId}:${task.nodeOrder}`
      let bucket = buckets.get(key)

      if (!bucket) {
        bucket = {
          templateId: instance.templateId,
          templateName: instance.templateSnapshot.templateName,
          nodeOrder: task.nodeOrder,
          nodeName: task.nodeName,
          handledCount: 0,
          durations: [],
        }
        buckets.set(key, bucket)
      }

      bucket.handledCount += 1
      bucket.durations.push(roundHours(task.createdAt, task.actedAt))
    }

    return [
      ...buckets.values(),
    ]
      .map(bucket => ({
        templateId: bucket.templateId,
        templateName: bucket.templateName,
        nodeOrder: bucket.nodeOrder,
        nodeName: bucket.nodeName,
        handledCount: bucket.handledCount,
        avgHandleHours: average(bucket.durations),
      }))
      .sort((left, right) => right.handledCount - left.handledCount)
  }
}
