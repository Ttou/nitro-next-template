import type { Job } from 'bullmq'
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { EntityManager } from '@mikro-orm/mysql'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { SysOperLogEntity } from '~db/entities'
import { RemoteIpService } from '~server/remote'
import { QueueNameEnum } from './queues.constant'

export interface OperLogQueueData {
  title: string
  businessType: IOperLogBusinessTypeEnum
  method: string
  requestMethod: string
  operName: string
  operUrl: string
  operIp: string
  operParam?: string
  status: number
  errorMsg?: string
  operateTime: Date
  costTime: number
}

@Processor(
  QueueNameEnum.OPER_LOG,
  {
    removeOnComplete: {
      age: 2 * 24 * 60 * 60,
      count: 100,
    },
    removeOnFail: {
      age: 5 * 24 * 60 * 60,
      count: 100,
    },
  },
)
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
