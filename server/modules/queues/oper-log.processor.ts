import type { Job } from 'bullmq'
import type { Database } from '~db/database'
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { sysOperLog } from '~db/schema'
import { RemoteIpService } from '~server/modules/remote'
import { QueueNameEnum } from './queues.constant'

/** 操作日志队列任务数据 */
export interface OperLogQueueData {
  /** 操作模块名，如「用户管理」 */
  title: string
  /** 业务类型（新增、修改、删除等） */
  businessType: IOperLogBusinessTypeEnum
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

/**
 * 操作日志消费者：解析 IP 归属地后落库，失败交由 BullMQ 重试
 */
@Processor(QueueNameEnum.OPER_LOG)
export class OperLogProcessor extends WorkerHost {
  private readonly logger = new Logger(OperLogProcessor.name)

  constructor(
    private readonly remoteIpService: RemoteIpService,
    @InjectDrizzle() private readonly db: Database,
  ) {
    super()
  }

  async process(job: Job<OperLogQueueData>) {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { operIp, operateTime, ...rest } = job.data

    let location: string
    try {
      location = await this.remoteIpService.toLocation(operIp)
    }
    catch (error) {
      // 解析失败降级为「未知」，避免因此丢掉整条操作日志
      this.logger.error(error)
      location = '未知'
    }

    try {
      await this.db
        .insert(sysOperLog)
        .values({
          ...rest,
          operIp,
          location,
          operateTime: new Date(operateTime),
        })
    }
    catch (error) {
      // 交给 BullMQ 重试，最终失败的任务留在 failed 集合便于排查
      this.logger.error(error)
      throw error
    }
  }
}
