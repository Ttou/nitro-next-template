import type { Job } from 'bullmq'
import type { LoginLogQueueData } from '~server/constants'
import { Worker } from 'bullmq'
import { sysLoginLog } from '~db/schema'
import { QueueNameEnum } from '~server/constants'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { getBullConnection, getBullPrefix } from '~server/container/infra/queues'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('login-log')

/** 登录日志消费者：落库，失败交由 BullMQ 重试 */
export function startLoginLogWorker() {
  const worker = new Worker<LoginLogQueueData>(QueueNameEnum.LOGIN_LOG, async (job: Job<LoginLogQueueData>) => {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { ip, operateTime, ...rest } = job.data

    await resolve(Database).client.insert(sysLoginLog).values({
      ...rest,
      ip,
      // 待接入第三方 IP 归属地服务后替换
      location: '内网IP',
      operateTime: new Date(operateTime),
    })
  }, {
    prefix: getBullPrefix(),
    connection: getBullConnection(),
    concurrency: 5,
  })

  worker.on('failed', (job, error) => {
    logger.error(`任务失败 job=${job?.id ?? '-'}: ${error.message}`)
  })

  return worker
}
