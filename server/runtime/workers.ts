/**
 * 队列消费者的统一启停
 *
 * Web 进程（`server/plugins/queue-workers.ts`）与独立 worker 进程（`scripts/worker.ts`）
 * 共用这一处编排，避免两边的消费者清单与定时任务注册逻辑走偏。
 */
import type { Worker } from 'bullmq'
import type { StringValue } from 'ms'
import { getConfig } from '~server/compat/config'
import { logger } from '~server/compat/logger'
import { storageOrphanQueue } from '~server/compat/queues'
import { parseMs } from '~shared/utils'
import { startLoginLogWorker } from './login-log-worker'
import { startMailWorker } from './mail-worker'
import { startOperLogWorker } from './oper-log-worker'
import { startStorageOrphanWorker } from './storage-orphan'

/**
 * 调度器 ID
 *
 * `upsertJobScheduler` 按 ID 覆盖，多实例部署或重启都不会叠加出重复任务。
 */
const SCHEDULER_ID = 'storage-orphan-sweep'

export interface QueueWorkers {
  close: () => Promise<void>
}

/**
 * 注册或移除孤儿清理定时任务
 *
 * 调度器存在 Redis 里，关掉开关后不会自动消失，需要主动移除遗留排期。
 */
async function syncStorageOrphanSchedule() {
  const { enabled, every, retentionDays, dryRun } = getConfig()['storage-cleanup']

  if (!enabled) {
    const removed = await storageOrphanQueue.removeJobScheduler(SCHEDULER_ID)
    logger.info(removed
      ? '[storage-orphan] 未启用，已移除遗留的定时任务'
      : '[storage-orphan] 未启用，跳过定时任务注册')
    return
  }

  await storageOrphanQueue.upsertJobScheduler(
    SCHEDULER_ID,
    {
      every: parseMs('milliseconds', every as StringValue),
    },
    {
      name: 'sweep',
    },
  )

  logger.info(`[storage-orphan] 已注册：每 ${every} 执行一次，保留 ${retentionDays} 天，${dryRun
    ? 'dryRun（只统计不删除）'
    : '将实际删除'}`)
}

/** 启动全部队列消费者，返回统一的关闭方法 */
export async function startQueueWorkers(): Promise<QueueWorkers> {
  const workers: Worker[] = [
    startLoginLogWorker(),
    startMailWorker(),
    startOperLogWorker(),
    startStorageOrphanWorker(),
  ]

  logger.info('[queue] 消费者已启动：login-log / oper-log / mail / storage-orphan')

  await syncStorageOrphanSchedule()

  return {
    async close() {
      await Promise.all(workers.map(worker => worker.close()))
      await storageOrphanQueue.close()
    },
  }
}
