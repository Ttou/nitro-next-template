import { EntityManager } from '@mikro-orm/mysql'
import { Injectable, Logger } from '@nestjs/common'
import { WorkflowClient, WorkflowNotFoundError } from '@nestjs/workflows'
import dayjs from 'dayjs'
import { chunk } from 'es-toolkit'
import {
  SysApprovalCcEntity,
  SysApprovalInstanceEntity,
  SysApprovalLogEntity,
  SysApprovalTaskEntity,
  SysConfigEntity,
  SysStorageFileEntity,
} from '~db/entities'
import { s3Disk } from '~server/config'
import { ApprovalInstanceStatusEnum, YesOrNoEnum } from '~shared/enums'

/** 保留天数配置键：0 表示不自动清理 */
const RETENTION_CONFIG_KEY = 'sys.approval.archiveRetentionDays'
/** 每批处理的实例数：控制单次事务与内存占用 */
const INSTANCE_BATCH_SIZE = 200
/** 存储对象与文件记录的删除批次 */
const STORAGE_BATCH_SIZE = 1000

/** 单次归档清理的统计结果 */
export interface ApprovalArchiveSweepResult {
  /** 保留天数 */
  retentionDays: number
  /** 删除边界，早于该时间结束的实例会被清理 */
  cutoff: Date
  /** 删除的实例数 */
  deletedInstances: number
  /** 删除的任务数 */
  deletedTasks: number
  /** 删除的日志数 */
  deletedLogs: number
  /** 删除的抄送记录数 */
  deletedCcs: number
  /** 删除的附件文件数 */
  deletedFiles: number
  /** 因工作流未结束而跳过的实例数 */
  skippedInstances: number
}

/**
 * 审批数据归档清理。
 *
 * 只清理已结束且超过保留期的实例，并同步删除：
 * - 工作流 journal（`nest_workflows_*`），通过 `WorkflowClient.delete()`
 * - 实例 / 任务 / 日志 / 抄送
 * - 仅被这些实例引用的附件（重提会复用原附件，因此删除前检查剩余引用）
 *
 * 工作流未结束时跳过该实例，保留数据待下次重试，避免删除仍在流转的单据。
 */
@Injectable()
export class ApprovalArchiveService {
  private readonly logger = new Logger(ApprovalArchiveService.name)

  constructor(
    private readonly em: EntityManager,
    private readonly client: WorkflowClient,
  ) {}

  /** 读取保留天数：缺失或非法值按不清理处理，避免误删 */
  private async readRetentionDays(em: EntityManager): Promise<number> {
    const config = await em.findOne(SysConfigEntity, {
      configKey: RETENTION_CONFIG_KEY,
      isDelete: YesOrNoEnum.NO,
    })
    const value = Number(config?.configValue ?? 0)

    return Number.isFinite(value) && value > 0
      ? Math.floor(value)
      : 0
  }

  /** 按批次清理过期审批数据 */
  async sweep(): Promise<ApprovalArchiveSweepResult | undefined> {
    const em = this.em.fork()
    const retentionDays = await this.readRetentionDays(em)

    if (retentionDays <= 0) {
      this.logger.log('审批数据归档清理未启用（sys.approval.archiveRetentionDays=0），跳过本次执行')

      return
    }

    const cutoff = dayjs().subtract(retentionDays, 'day').toDate()
    const result: ApprovalArchiveSweepResult = {
      retentionDays,
      cutoff,
      deletedInstances: 0,
      deletedTasks: 0,
      deletedLogs: 0,
      deletedCcs: 0,
      deletedFiles: 0,
      skippedInstances: 0,
    }
    const fileIds = new Set<string>()
    const skippedIds = new Set<string>()

    for (;;) {
      const skipFilter = skippedIds.size > 0
        ? {
            id: {
              $nin: [
                ...skippedIds,
              ],
            },
          }
        : {}
      const instances = await em.find(SysApprovalInstanceEntity, {
        status: {
          $in: [
            ApprovalInstanceStatusEnum.APPROVED,
            ApprovalInstanceStatusEnum.REJECTED,
            ApprovalInstanceStatusEnum.CANCELED,
          ],
        },
        updatedAt: { $lt: cutoff },
        ...skipFilter,
      }, {
        fields: [
          'id',
          'formData',
        ],
        limit: INSTANCE_BATCH_SIZE,
        orderBy: {
          updatedAt: 'asc',
        },
      })

      if (instances.length === 0) {
        break
      }

      const archived: typeof instances = []

      for (const instance of instances) {
        if (await this.deleteWorkflow(instance.id)) {
          archived.push(instance)
        }
        else {
          skippedIds.add(instance.id)
        }
      }

      // 整批都因工作流未结束被跳过时结束循环，避免反复查同一批
      if (archived.length === 0) {
        break
      }

      const ids = archived.map(instance => instance.id)

      for (const instance of archived) {
        collectFileIds(instance.formData, fileIds)
      }

      result.deletedCcs += await em.nativeDelete(SysApprovalCcEntity, {
        instanceId: { $in: ids },
      })
      result.deletedLogs += await em.nativeDelete(SysApprovalLogEntity, {
        instanceId: { $in: ids },
      })
      result.deletedTasks += await em.nativeDelete(SysApprovalTaskEntity, {
        instanceId: { $in: ids },
      })
      result.deletedInstances += await em.nativeDelete(SysApprovalInstanceEntity, {
        id: { $in: ids },
      })
    }

    result.skippedInstances = skippedIds.size
    await this.deleteUnreferencedFiles(em, fileIds, result)

    this.logger.log(`审批数据归档清理完成：${JSON.stringify(result)}`)

    return result
  }

  /** 删除工作流及其 journal；已不存在视为成功，未结束则跳过并保留业务数据 */
  private async deleteWorkflow(instanceId: string): Promise<boolean> {
    try {
      await this.client.delete(instanceId)

      return true
    }
    catch (error) {
      if (error instanceof WorkflowNotFoundError) {
        return true
      }

      this.logger.warn(`审批工作流 ${instanceId} 未删除，保留业务数据：${errorMessage(error)}`)

      return false
    }
  }

  /** 删除不再被任何审批实例引用的附件：先删存储对象，再删文件记录 */
  private async deleteUnreferencedFiles(em: EntityManager, fileIds: Set<string>, result: ApprovalArchiveSweepResult) {
    if (fileIds.size === 0) {
      return
    }

    const removableIds: string[] = []
    const removableKeys: string[] = []

    for (const fileId of fileIds) {
      const rows = await em.getConnection().execute(
        `select 1 from \`sys_approval_instance\` where \`is_delete\` = ? and json_search(\`form_data\`, 'one', ?) is not null limit 1`,
        [
          YesOrNoEnum.NO,
          fileId,
        ],
      ) as unknown[]

      // 仍有实例引用（典型场景：驳回后重新提交复用了原附件），不能删
      if (rows.length > 0) {
        continue
      }

      const file = await em.findOne(SysStorageFileEntity, { id: fileId }, {
        fields: [
          'id',
          'key',
        ],
      })

      if (file) {
        removableIds.push(file.id)
        removableKeys.push(file.key)
      }
    }

    for (const keys of chunk(removableKeys, STORAGE_BATCH_SIZE)) {
      try {
        await s3Disk.delete(keys)
        result.deletedFiles += keys.length
      }
      catch (error) {
        // 存储删除失败时保留记录，交给孤儿文件清理对账，避免记录先没、对象残留
        this.logger.warn(`审批附件删除失败，保留文件记录：${errorMessage(error)}`)
        return
      }
    }

    for (const ids of chunk(removableIds, STORAGE_BATCH_SIZE)) {
      await em.nativeDelete(SysStorageFileEntity, {
        id: { $in: ids },
      })
    }
  }
}

/** 日志里统一把未知错误转成可读文本 */
function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : String(error)
}

/** 从表单值里收集附件记录：只认带 id 且带文件元信息的对象，避免误删普通 ID 字段 */
function collectFileIds(value: unknown, target: Set<string>) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectFileIds(item, target)
    }

    return
  }

  if (!value || typeof value !== 'object') {
    return
  }

  const record = value as Record<string, unknown>

  if (typeof record.id === 'string'
    && (typeof record.key === 'string' || typeof record.name === 'string')) {
    target.add(record.id)
  }

  for (const child of Object.values(record)) {
    collectFileIds(child, target)
  }
}
