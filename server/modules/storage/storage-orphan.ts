/**
 * 孤儿文件清理：双向比对存储与数据库，支持 dryRun 与保留期，由 bullmq 定时触发。
 */
import type { Job } from 'bullmq'
import { Worker } from 'bullmq'
import { asc, inArray } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { sysStorageFile } from '~db/schema'
import { isManagedStorageKey, QueueNameEnum, STORAGE_TEMP_PREFIX } from '~server/constants'
import { getConfig } from '~server/infra/config'
import { db } from '~server/infra/db'
import { createLogger } from '~server/infra/logger'
import { bullConnection, bullPrefix } from '~server/infra/queues'
import { deleteObjects, listAllObjects } from '~server/lib/s3'

const logger = createLogger('storage-orphan')

/** 单次 DeleteObjects 上限，S3 协议限制 */
const DELETE_BATCH_SIZE = 1000

/** 数据库分页扫描的页长 */
const RECORD_PAGE_SIZE = 500

/** 一天的毫秒数，用于把保留天数换算为时间边界 */
const DAY_IN_MS = 24 * 60 * 60 * 1000

/** 单次清理的统计结果，dryRun 时全部为预估数量 */
export interface StorageOrphanSweepResult {
  /** 是否为只统计不删除的试运行 */
  dryRun: boolean
  /** 保留天数 */
  retentionDays: number
  /** 存储侧扫描到的受管对象数 */
  scannedObjects: number
  /** 数据库侧扫描到的记录数 */
  scannedRecords: number
  /** 键不符合统一格式、不参与对账的记录数 */
  unmanagedRecords: number
  /** 存储中存在但无记录的对象数 */
  orphanObjects: number
  /** 有记录但存储中已不存在的记录数 */
  danglingRecords: number
  /** 实际删除的对象数 */
  deletedObjects: number
  /** 实际删除的记录数 */
  deletedRecords: number
  /** 超过保留期的临时对象数（分片上传、导入任务中转数据） */
  expiredTempObjects: number
  deletedTempObjects: number
}

/**
 * 双向比对存储与数据库：
 * - 对象存在、库里没记录 → 上传中途失败或记录被误删，删对象
 * - 库里有记录、对象不存在 → 对象被外部清理，删记录
 *
 * 两类都只处理早于保留期的数据，给「上传完成但业务还没落引用」留缓冲。
 */
export async function sweepStorageOrphans(): Promise<StorageOrphanSweepResult | undefined> {
  const { enabled, retentionDays, dryRun } = getConfig()['storage-cleanup']

  // 支持手动触发，未启用定时任务时也要守住
  if (!enabled) {
    logger.warn('孤儿文件清理未启用（STORAGE_CLEANUP_ENABLED），跳过本次执行')
    return
  }

  const cutoff = new Date(Date.now() - retentionDays * DAY_IN_MS)

  // #region 存储侧索引：key -> lastModified
  const objects = new Map<string, Date>()
  const expiredTempKeys: string[] = []

  for await (const entry of listAllObjects()) {
    // 临时对象（分片上传、导入任务）超期后直接清理
    if (entry.key.startsWith(STORAGE_TEMP_PREFIX)) {
      if (entry.lastModified < cutoff) {
        expiredTempKeys.push(entry.key)
      }
      continue
    }

    // 只处理上传接口产出的键，桶里其他数据不参与对账
    if (!isManagedStorageKey(entry.key)) {
      continue
    }
    objects.set(entry.key, entry.lastModified)
  }
  // #endregion

  // #region 数据库侧分页扫描，只保留 key 集合与候选 id，避免整表进内存
  const recordKeys = new Set<string>()
  const danglingIds: string[] = []
  let scannedRecords = 0
  let unmanagedRecords = 0

  for (let offset = 0; ; offset += RECORD_PAGE_SIZE) {
    const records = await db
      .select({
        id: sysStorageFile.id,
        key: sysStorageFile.key,
        createdAt: sysStorageFile.createdAt,
      })
      .from(sysStorageFile)
      .orderBy(asc(sysStorageFile.createdAt))
      .limit(RECORD_PAGE_SIZE)
      .offset(offset)

    if (records.length === 0) {
      break
    }

    scannedRecords += records.length

    for (const record of records) {
      // 键不符合统一格式（历史数据或外部写入）不参与对账：
      // 这类对象不在上面的索引里，按「悬挂记录」处理会删掉记录却把对象留在桶里
      if (!isManagedStorageKey(record.key)) {
        unmanagedRecords += 1
        continue
      }

      recordKeys.add(record.key)

      // 对象不在了，且记录早于保留期，才算悬挂记录
      if (!objects.has(record.key) && record.createdAt < cutoff) {
        danglingIds.push(record.id)
      }
    }

    if (records.length < RECORD_PAGE_SIZE) {
      break
    }
  }
  // #endregion

  // 安全阀：库里有记录却一个对象都列不出来，多半是 bucket / 前缀配错，
  // 此时继续删记录会把正常数据清空
  if (scannedRecords > 0 && objects.size === 0) {
    throw new Error('存储侧未列出任何对象，疑似 S3 bucket / 前缀配置错误，已中止清理')
  }

  // #region 双向比对
  const orphanKeys = [
    ...objects,
  ]
    .filter(([key, lastModified]) => !recordKeys.has(key) && lastModified < cutoff)
    .map(([key]) => key)

  const result: StorageOrphanSweepResult = {
    dryRun,
    retentionDays,
    scannedObjects: objects.size,
    scannedRecords,
    unmanagedRecords,
    orphanObjects: orphanKeys.length,
    danglingRecords: danglingIds.length,
    deletedObjects: 0,
    deletedRecords: 0,
    expiredTempObjects: expiredTempKeys.length,
    deletedTempObjects: 0,
  }
  // #endregion

  if (dryRun) {
    const samples = orphanKeys.slice(0, 5)
    logger.info(`[dryRun] ${JSON.stringify(result)}${samples.length > 0
      ? `，示例 key：${samples.join(', ')}`
      : ''}`)
    return result
  }

  // 先删对象再删记录：即使中途失败，留下的也是「有记录无对象」，下一轮仍可自愈
  for (const keys of chunk(orphanKeys, DELETE_BATCH_SIZE)) {
    await deleteObjects(keys)
    result.deletedObjects += keys.length
  }

  for (const keys of chunk(expiredTempKeys, DELETE_BATCH_SIZE)) {
    await deleteObjects(keys)
    result.deletedTempObjects += keys.length
  }

  for (const ids of chunk(danglingIds, DELETE_BATCH_SIZE)) {
    const [deleted] = await db
      .delete(sysStorageFile)
      .where(inArray(sysStorageFile.id, ids))
    result.deletedRecords += deleted.affectedRows
  }

  logger.info(`清理完成：${JSON.stringify(result)}`)

  return result
}

export function startStorageOrphanWorker() {
  const worker = new Worker(QueueNameEnum.STORAGE_ORPHAN, async (_job: Job) => {
    return await sweepStorageOrphans()
  }, {
    prefix: bullPrefix,
    connection: bullConnection,
    concurrency: 1,
  })

  worker.on('failed', (job, error) => {
    logger.error(`任务失败 job=${job?.id ?? '-'}: ${error.message}`)
  })

  return worker
}
