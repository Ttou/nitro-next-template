import { definePlugin } from 'nitro'
import { createLogger } from '~server/infra/logger'
import { jobQueue } from '~server/infra/queues'
import { syncAllJobSchedulers } from '~server/modules/job/scheduler'
import { startJobWorker } from '~server/queue/job-worker'

const logger = createLogger('job')

/** 定时任务消费者与调度对齐：先按数据库注册排期，再启动 Worker */
export default definePlugin(async (nitroApp) => {
  await syncAllJobSchedulers()

  const worker = startJobWorker()

  logger.info('worker started')

  nitroApp.hooks.hook('close', async () => {
    await worker.close()
    await jobQueue.close()
  })
})
