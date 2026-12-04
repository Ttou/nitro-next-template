import { definePlugin } from 'nitro'
import { createLogger } from '~server/infra/logger'
import { startLoginLogWorker } from '~server/queue/login-log-worker'

const logger = createLogger('login-log')

/** 进程级登录日志队列消费者：随 Nitro 启停 */
export default definePlugin((nitroApp) => {
  const worker = startLoginLogWorker()

  logger.info('worker started')

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
  })
})
