/**
 * 孤儿文件清理：双向比对存储与数据库，支持 dryRun 与保留期，由定时任务模块调度。
 */
import type { AppConfigService } from '~server/container/infra/config'
import type { Database } from '~server/container/infra/db'
import { and, asc, eq, gt, inArray, or } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { sysStorageFile } from '~db/schema'
import { isManagedStorageKey, STORAGE_TEMP_PREFIX } from '~server/constants'
import { Component } from '~server/container/component'
import { createLogger } from '~server/lib/logger'
import { abortMultipart, deleteObjects, listAllObjects, listMultipartUploads } from '~server/lib/s3'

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
  /** 超过保留期仍未完成的分片上传数 */
  staleUploads: number
  /** 实际中止的分片上传数 */
  abortedUploads: number
}

/** 孤儿文件清理：存储与数据库双向对账 */
export class StorageOrphanService extends Component<{ config: AppConfigService, db: Database }> {
  static override readonly key = 'storageOrphan'
  static override readonly order = 230

  /**
   * 双向比对存储与数据库：
   * - 对象存在、库里没记录 → 上传中途失败或记录被误删，删对象
   * - 库里有记录、对象不存在 → 对象被外部清理，删记录
   *
   * 两类都只处理早于保留期的数据，给「上传完成但业务还没落引用」留缓冲。
   *
   * 内存只与记录数相关：数据库侧按 keyset 分页收集 key，对象侧流式遍历、
   * 命中即从记录集合里划掉，桶里有多少对象都不进内存。
   */
  async sweep(): Promise<StorageOrphanSweepResult> {
    const { retentionDays, dryRun } = this.deps.config.value['storage-cleanup']
    const db = this.deps.db.client

    const cutoff = new Date(Date.now() - retentionDays * DAY_IN_MS)

    // #region 数据库侧 keyset 分页：createdAt + id 游标，避免 offset 深分页越来越慢
    const records = new Map<string, { id: string, createdAt: Date }>()
    let scannedRecords = 0
    let unmanagedRecords = 0
    let cursor: { createdAt: Date, id: string } | undefined

    for (;;) {
      const page = await db
        .select({
          id: sysStorageFile.id,
          key: sysStorageFile.key,
          createdAt: sysStorageFile.createdAt,
        })
        .from(sysStorageFile)
        .where(cursor
          ? or(
              gt(sysStorageFile.createdAt, cursor.createdAt),
              and(
                eq(sysStorageFile.createdAt, cursor.createdAt),
                gt(sysStorageFile.id, cursor.id),
              ),
            )
          : undefined)
        .orderBy(asc(sysStorageFile.createdAt), asc(sysStorageFile.id))
        .limit(RECORD_PAGE_SIZE)

      if (page.length === 0) {
        break
      }

      scannedRecords += page.length

      for (const record of page) {
        // 键不符合统一格式（历史数据或外部写入）不参与对账：
        // 这类对象不在下面的遍历里，按「悬挂记录」处理会删掉记录却把对象留在桶里
        if (!isManagedStorageKey(record.key)) {
          unmanagedRecords += 1
          continue
        }

        // key 上有唯一索引，同一个 key 只会有一条记录
        records.set(record.key, { id: record.id, createdAt: record.createdAt })
      }

      const last = page[page.length - 1]!
      cursor = { createdAt: last.createdAt, id: last.id }

      if (page.length < RECORD_PAGE_SIZE) {
        break
      }
    }
    // #endregion

    // #region 存储侧流式比对：命中记录即划掉，遍历结束后剩下的就是悬挂记录
    const orphanKeys: string[] = []
    const expiredTempKeys: string[] = []
    let scannedObjects = 0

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

      scannedObjects += 1

      // 库里有记录：对象存在，划掉后集合里剩下的记录即「有记录无对象」
      if (records.delete(entry.key)) {
        continue
      }

      if (entry.lastModified < cutoff) {
        orphanKeys.push(entry.key)
      }
    }
    // #endregion

    // 安全阀：库里有记录却一个对象都列不出来，多半是 bucket / 前缀配错，
    // 此时继续删记录会把正常数据清空
    if (scannedRecords > 0 && scannedObjects === 0) {
      throw new Error('存储侧未列出任何对象，疑似 S3 bucket / 前缀配置错误，已中止清理')
    }

    // #region 超期未完成的分片上传：会话 24h 过期后不会主动中止，存储侧分片会一直占用
    const staleUploads = (await listMultipartUploads())
      .filter(upload => upload.initiated < cutoff)
    // #endregion

    // #region 双向比对结果
    const danglingIds = [
      ...records.values(),
    ]
      .filter(record => record.createdAt < cutoff)
      .map(record => record.id)

    const result: StorageOrphanSweepResult = {
      dryRun,
      retentionDays,
      scannedObjects,
      scannedRecords,
      unmanagedRecords,
      orphanObjects: orphanKeys.length,
      danglingRecords: danglingIds.length,
      deletedObjects: 0,
      deletedRecords: 0,
      expiredTempObjects: expiredTempKeys.length,
      deletedTempObjects: 0,
      staleUploads: staleUploads.length,
      abortedUploads: 0,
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

    // 中止超期分片上传：已上传分片由存储服务回收，不会产生孤儿对象
    for (const upload of staleUploads) {
      await abortMultipart(upload.key, upload.uploadId)
      result.abortedUploads += 1
    }

    logger.info(`清理完成：${JSON.stringify(result)}`)

    return result
  }
}
