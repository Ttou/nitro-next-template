import { definePlugin } from 'nitro'
import { logger } from '~server/compat/logger'
import { startLoginLogWorker } from '~server/runtime/login-log-worker'

/** 进程级登录日志队列消费者：随 Nitro 启停 */
export default definePlugin((nitroApp) => {
  const worker = startLoginLogWorker()

  logger.info('[login-log] worker started')

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
  })
})
