import type { Job } from 'bullmq'
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { EntityManager } from '@mikro-orm/mysql'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { SysOperLogEntity } from '~db/entities'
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
 * 操作日志消费者：落库，失败交由 BullMQ 重试
 */
@Processor(QueueNameEnum.OPER_LOG)
export class OperLogProcessor extends WorkerHost {
  private readonly logger = new Logger(OperLogProcessor.name)

  constructor(
    private readonly em: EntityManager,
  ) {
    super()
  }

  async process(job: Job<OperLogQueueData>) {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { operIp, operateTime, ...rest } = job.data
    // 注入的是全局 EM，worker 常驻需按 job fork，避免身份映射无限增长
    const em = this.em.fork()

    try {
      const operLog = em.create(SysOperLogEntity, {
        ...rest,
        operIp,
        // 待接入第三方 IP 归属地服务后替换
        location: '内网IP',
        operateTime: new Date(operateTime),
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
