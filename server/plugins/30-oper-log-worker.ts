import { definePlugin } from 'nitro'
import { logger } from '~server/infra/logger'
import { startOperLogWorker } from '~server/queue/oper-log-worker'

/** 进程级操作日志队列消费者：随 Nitro 启停 */
export default definePlugin((nitroApp) => {
  const worker = startOperLogWorker()

  logger.info('[oper-log] worker started')

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
  })
})
