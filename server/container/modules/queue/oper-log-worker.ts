import type { Job } from 'bullmq'
import type { OperLogQueueData } from '~server/constants'
import type { Database } from '~server/container/infra/db'
import type { Queues } from '~server/container/infra/queues'
import { sysOperLog } from '~db/schema'
import { QueueNameEnum } from '~server/constants'
import { QueueWorker } from '~server/container/worker'

/** 操作日志消费者：落库，失败交由 BullMQ 重试 */
export class OperLogWorker extends QueueWorker<OperLogQueueData, {
  db: Database
  queues: Queues
}> {
  static override readonly key = 'operLogWorker'
  static override readonly order = 410

  readonly workerName = 'oper-log'
  readonly queueName = QueueNameEnum.OPER_LOG
  readonly concurrency = 5

  async process(job: Job<OperLogQueueData>): Promise<void> {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { operIp, operateTime, ...rest } = job.data

    await this.deps.db.client.insert(sysOperLog).values({
      ...rest,
      operIp,
      // 待接入第三方 IP 归属地服务后替换
      location: '内网IP',
      operateTime: new Date(operateTime),
    })
  }
}
