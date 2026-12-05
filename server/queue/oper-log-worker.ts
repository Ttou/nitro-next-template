import type { Job } from 'bullmq'
import type { OperLogQueueData } from '~server/constants'
import { Worker } from 'bullmq'
import { sysOperLog } from '~db/schema'
import { QueueNameEnum } from '~server/constants'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { getBullConnection, getBullPrefix } from '~server/container/infra/queues'
import { createLogger } from '~server/lib/logger'

const logger = createLogger('oper-log')

/** 操作日志消费者：落库，失败交由 BullMQ 重试 */
export function startOperLogWorker() {
  const worker = new Worker<OperLogQueueData>(QueueNameEnum.OPER_LOG, async (job: Job<OperLogQueueData>) => {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { operIp, operateTime, ...rest } = job.data

    await resolve(Database).client.insert(sysOperLog).values({
      ...rest,
      operIp,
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
