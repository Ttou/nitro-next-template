import type { Job } from 'bullmq'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { LogRetentionService } from './log-retention.service'
import { QueueNameEnum } from './queues.constant'

/**
 * 日志自动清理消费者：实际清理逻辑在 LogRetentionService，
 * 这里只负责在队列任务触发时执行一次。
 */
@Processor(QueueNameEnum.LOG_RETENTION, { concurrency: 1 })
export class LogRetentionProcessor extends WorkerHost {
  constructor(
    private readonly logRetentionService: LogRetentionService,
  ) {
    super()
  }

  async process(_job: Job) {
    return await this.logRetentionService.sweep()
  }
}
