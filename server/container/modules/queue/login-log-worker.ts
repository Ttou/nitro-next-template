import type { Job } from 'bullmq'
import type { LoginLogQueueData } from '~server/constants'
import type { Database } from '~server/container/infra/db'
import type { Queues } from '~server/container/infra/queues'
import { sysLoginLog } from '~db/schema'
import { QueueNameEnum } from '~server/constants'
import { QueueWorker } from '~server/container/worker'

/** 登录日志消费者：落库，失败交由 BullMQ 重试 */
export class LoginLogWorker extends QueueWorker<LoginLogQueueData, {
  db: Database
  queues: Queues
}> {
  static override readonly key = 'loginLogWorker'
  static override readonly order = 400

  readonly workerName = 'login-log'
  readonly queueName = QueueNameEnum.LOGIN_LOG
  readonly concurrency = 5

  async process(job: Job<LoginLogQueueData>): Promise<void> {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { ip, operateTime, ...rest } = job.data

    await this.deps.db.client.insert(sysLoginLog).values({
      ...rest,
      ip,
      // 待接入第三方 IP 归属地服务后替换
      location: '内网IP',
      operateTime: new Date(operateTime),
    })
  }
}
