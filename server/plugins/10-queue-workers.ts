import { definePlugin } from 'nitro'
import { resolve } from '~server/container'
import { JobSchedulerService } from '~server/container/modules/job/scheduler'
import { createLogger } from '~server/lib/logger'
import { startJobWorker } from '~server/queue/job-worker'
import { startLoginLogWorker } from '~server/queue/login-log-worker'
import { startMailWorker } from '~server/queue/mail-worker'
import { startOperLogWorker } from '~server/queue/oper-log-worker'

const logger = createLogger('queue')

/** 进程级队列消费者：先按数据库对齐定时任务排期，再统一启动与关闭 */
export default definePlugin(async (nitroApp) => {
  await resolve(JobSchedulerService).syncAll()

  const workers = [
    startLoginLogWorker(),
    startMailWorker(),
    startOperLogWorker(),
    startJobWorker(),
  ]

  logger.info(`workers started: ${workers.length}`)

  nitroApp.hooks.hook('close', async () => {
    await Promise.all(workers.map(worker => worker.close()))
  })
})
