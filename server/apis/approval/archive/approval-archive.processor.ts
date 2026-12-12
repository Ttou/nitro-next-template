import type { Job } from 'bullmq'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { QueueNameEnum } from '~server/modules/queues'
import { ApprovalArchiveService } from './approval-archive.service'

/**
 * 审批数据归档清理消费者：实际清理逻辑在 ApprovalArchiveService，
 * 这里只负责在队列任务触发时执行一次。
 */
@Processor(QueueNameEnum.APPROVAL_ARCHIVE, { concurrency: 1 })
export class ApprovalArchiveProcessor extends WorkerHost {
  constructor(
    private readonly archiveService: ApprovalArchiveService,
  ) {
    super()
  }

  async process(_job: Job) {
    return await this.archiveService.sweep()
  }
}
