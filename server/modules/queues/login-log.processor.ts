import type { Job } from 'bullmq'
import type { Database } from '~db/database'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { HttpStatus, Logger } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { sysLoginLog } from '~db/schema'
import { RemoteIpService } from '~server/modules/remote'
import { QueueNameEnum } from './queues.constant'

/** 登录日志队列任务数据 */
export interface LoginLogQueueData {
  /** 客户端 IP，消费时据此解析归属地 */
  ip: string
  /** 登录账号 */
  userName: string
  /** 客户端 UA */
  userAgent: string
  /** 登录成功后签发的 token，失败时不记录 */
  token?: string
  /** 登录请求开始时间 */
  operateTime: Date
  /** 登录耗时（毫秒） */
  costTime: number
  /** HTTP 状态码，用于区分成功/失败 */
  status: HttpStatus
  /** 失败原因 */
  errorMsg?: string
}

/**
 * 登录日志消费者：解析 IP 归属地后落库，解析失败降级为「未知」
 */
@Processor(QueueNameEnum.LOGIN_LOG)
export class LoginLogProcessor extends WorkerHost {
  private readonly logger = new Logger(LoginLogProcessor.name)

  constructor(
    private readonly remoteIpService: RemoteIpService,
    @InjectDrizzle() private readonly db: Database,
  ) {
    super()
  }

  async process(job: Job<LoginLogQueueData>) {
    // BullMQ 以 JSON 序列化任务数据，Date 到消费端已是 ISO 字符串，插入前需还原
    const { ip, operateTime, ...rest } = job.data

    let location: string
    try {
      location = await this.remoteIpService.toLocation(ip)
    }
    catch (error) {
      // 解析失败降级为「未知」，避免因此丢掉整条登录日志
      this.logger.error(error)
      location = '未知'
    }

    try {
      await this.db
        .insert(sysLoginLog)
        .values({
          ...rest,
          ip,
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
