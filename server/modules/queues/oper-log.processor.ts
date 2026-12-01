import type { Job } from 'bullmq'
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { EntityManager } from '@mikro-orm/mysql'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { SysOperLogEntity } from '~db/entities'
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
    private readonly em: EntityManager,
  ) {
    super()
  }

  async process(job: Job<OperLogQueueData>) {
    const { operIp, ...rest } = job.data
    // 注入的是全局 EM，worker 常驻需按 job fork，避免身份映射无限增长
    const em = this.em.fork()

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
      const operLog = em.create(SysOperLogEntity, {
        ...rest,
        operIp,
        location,
      })

      await em.persist(operLog).flush()
    }
    catch (error) {
      // 交给 BullMQ 重试，最终失败的任务留在 failed 集合便于排查
      this.logger.error(error)
      throw error
    }
  }
}
