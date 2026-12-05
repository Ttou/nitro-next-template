import type { Job } from 'bullmq'
import type { Database } from '~server/core/database'
import type { QueueRegistry } from '~server/core/queue-registry'
import type { IOperLogBusinessTypeEnumValue } from '~shared/enums'
import { sysOperLog } from '~db/schema'
import { QueueWorker } from '~server/container/queue-worker'
import { QueueNameEnum } from '~server/core/constants'

/** 操作日志队列任务数据 */
export interface IOperLogQueueData {
  /** 操作模块名，如「用户管理」 */
  title: string
  /** 业务类型（新增、修改、删除等） */
  businessType: IOperLogBusinessTypeEnumValue
  /** 控制器.方法名 */
  method: string
  /** HTTP 请求方法 */
  requestMethod: string
  /** 操作人用户名 */
  operName: string
  /** 请求路径 */
  operUrl: string
  /** 操作人 IP，消费时据此解析归属地 */
  operIp: string
  /** 已脱敏的请求参数 */
  operParam?: string
  /** 响应状态码 */
  status: number
  /** 失败原因 */
  errorMsg?: string
  /** 操作开始时间 */
  operateTime: Date
  /** 操作耗时（毫秒） */
  costTime: number
}

/** 操作日志消费者：落库，失败交由 BullMQ 重试 */
export class OperLogWorker extends QueueWorker<IOperLogQueueData, {
  db: Database
  queues: QueueRegistry
}> {
  static override readonly key = 'operLogWorker'
  static override readonly order = 410

  readonly workerName = 'oper-log'
  readonly queueName = QueueNameEnum.OPER_LOG
  readonly concurrency = 5

  async process(job: Job<IOperLogQueueData>): Promise<void> {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { operIp, operateTime, ...remainingFields } = job.data

    await this.deps.db.client.insert(sysOperLog).values({
      ...remainingFields,
      operIp,
      // 待接入第三方 IP 归属地服务后替换
      location: '内网IP',
      operateTime: new Date(operateTime),
    })
  }
}
