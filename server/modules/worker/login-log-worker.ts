import type { Job } from 'bullmq'
import type { Database } from '~server/core/database'
import type { QueueRegistry } from '~server/core/queue-registry'
import { sysLoginLog } from '~db/schema'
import { QueueWorker } from '~server/container/queue-worker'
import { QueueNameEnum } from '~server/core/constants'

/** 登录日志队列任务数据 */
export interface ILoginLogQueueData {
  /** 客户端 IP，消费时据此解析归属地 */
  ip: string
  /** 登录账号 */
  userName: string
  /** 客户端 UA */
  userAgent: string
  /** 登录请求开始时间 */
  operateTime: Date
  /** 登录耗时（毫秒） */
  costTime: number
  /** HTTP 状态码，用于区分成功/失败 */
  status: number
  /** 失败原因 */
  errorMsg?: string
}

/** 登录日志消费者：落库，失败交由 BullMQ 重试 */
export class LoginLogWorker extends QueueWorker<ILoginLogQueueData, {
  db: Database
  queues: QueueRegistry
}> {
  static override readonly key = 'loginLogWorker'
  static override readonly order = 400

  readonly workerName = 'login-log'
  readonly queueName = QueueNameEnum.LOGIN_LOG
  readonly concurrency = 5

  async process(job: Job<ILoginLogQueueData>): Promise<void> {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { ip, operateTime, ...remainingFields } = job.data

    await this.deps.db.client.insert(sysLoginLog).values({
      ...remainingFields,
      ip,
      // 待接入第三方 IP 归属地服务后替换
      location: '内网IP',
      operateTime: new Date(operateTime),
    })
  }
}
