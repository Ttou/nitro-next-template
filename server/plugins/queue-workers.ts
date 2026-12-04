import { definePlugin } from 'nitro'
import { getConfig } from '~server/compat/config'
import { logger } from '~server/compat/logger'
import { startQueueWorkers } from '~server/runtime/workers'

/**
 * 队列消费者：随 Nitro 启停
 *
 * `WORKER_ENABLED=false` 时不启动，交给独立 worker 进程消费，
 * 避免邮件发送、图片压缩等任务与 HTTP 请求抢同一个事件循环。
 */
export default definePlugin(async (nitroApp) => {
  if (!getConfig().worker.enabled) {
    logger.info('[queue] 当前进程未启用消费者（WORKER_ENABLED=false），由独立 worker 承担')
    return
  }

  const workers = await startQueueWorkers()

  nitroApp.hooks.hook('close', async () => {
    await workers.close()
  })
})
