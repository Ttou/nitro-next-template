import type { Job } from 'bullmq'
import type { OperLogQueueData } from '~server/constants'
import { Worker } from 'bullmq'
import { sysOperLog } from '~db/schema'
import { db } from '~server/compat/db'
import { logger } from '~server/compat/logger'
import { bullConnection, bullPrefix } from '~server/compat/queues'
import { QueueNameEnum } from '~server/constants'

/** 操作日志消费者：落库，失败交由 BullMQ 重试 */
export function startOperLogWorker() {
  const worker = new Worker<OperLogQueueData>(QueueNameEnum.OPER_LOG, async (job: Job<OperLogQueueData>) => {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { operIp, operateTime, ...rest } = job.data

    await db
      .insert(sysOperLog)
      .values({
        ...rest,
        operIp,
        // 待接入第三方 IP 归属地服务后替换
        location: '内网IP',
        operateTime: new Date(operateTime),
      })
  }, {
    prefix: bullPrefix,
    connection: bullConnection,
    concurrency: 1,
  })

  worker.on('failed', (job, error) => {
    logger.error(`[oper-log] 任务失败 job=${job?.id ?? '-'}: ${error.message}`)
  })

  return worker
}
