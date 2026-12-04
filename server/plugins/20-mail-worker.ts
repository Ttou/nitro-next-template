import { definePlugin } from 'nitro'
import { createLogger } from '~server/infra/logger'
import { startMailWorker } from '~server/queue/mail-worker'

const logger = createLogger('mail')

/** 进程级邮件队列消费者：随 Nitro 启停，与投递方共用同一 Redis 前缀 */
export default definePlugin((nitroApp) => {
  const worker = startMailWorker()

  logger.info('worker started')

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
  })
})
