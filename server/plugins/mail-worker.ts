import { definePlugin } from 'nitro'
import { logger } from '~server/compat/logger'
import { startMailWorker } from '~server/runtime/mail-worker'

/** 进程级邮件队列消费者：随 Nitro 启停，与投递方共用同一 Redis 前缀 */
export default definePlugin((nitroApp) => {
  const worker = startMailWorker()

  logger.info('[mail] worker started')

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
  })
})
