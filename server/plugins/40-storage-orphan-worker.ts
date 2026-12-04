import type { StringValue } from 'ms'
import { definePlugin } from 'nitro'
import { getConfig } from '~server/infra/config'
import { createLogger } from '~server/infra/logger'
import { storageOrphanQueue } from '~server/infra/queues'
import { startStorageOrphanWorker } from '~server/modules/storage/storage-orphan'
import { parseMs } from '~shared/utils'

const logger = createLogger('storage-orphan')

/**
 * 调度器 ID
 *
 * `upsertJobScheduler` 按 ID 覆盖，多实例部署或重启都不会叠加出重复任务。
 */
const SCHEDULER_ID = 'storage-orphan-sweep'

/** 孤儿文件清理消费者与定时调度：随 Nitro 启停 */
export default definePlugin(async (nitroApp) => {
  const worker = startStorageOrphanWorker()
  const { enabled, every, retentionDays, dryRun } = getConfig()['storage-cleanup']

  if (enabled) {
    await storageOrphanQueue.upsertJobScheduler(
      SCHEDULER_ID,
      {
        every: parseMs('milliseconds', every as StringValue),
      },
      {
        name: 'sweep',
      },
    )

    logger.info(`已注册：每 ${every} 执行一次，保留 ${retentionDays} 天，${dryRun
      ? 'dryRun（只统计不删除）'
      : '将实际删除'}`)
  }
  else {
    // 调度器存在 Redis 里，关掉开关后不会自动消失，这里顺手清掉遗留的排期
    const removed = await storageOrphanQueue.removeJobScheduler(SCHEDULER_ID)

    logger.info(removed
      ? '未启用，已移除遗留的定时任务'
      : '未启用，跳过定时任务注册')
  }

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
    await storageOrphanQueue.close()
  })
})
