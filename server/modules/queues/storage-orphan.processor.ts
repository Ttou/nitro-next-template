import type { Job } from 'bullmq'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { QueueNameEnum } from './queues.constant'
import { StorageOrphanService } from './storage-orphan.service'

/**
 * 孤儿文件清理消费者：实际清理逻辑在 StorageOrphanService，
 * 这里只负责在队列任务触发时执行一次。
 */
@Processor(QueueNameEnum.STORAGE_ORPHAN, { concurrency: 1 })
export class StorageOrphanProcessor extends WorkerHost {
  constructor(
    private readonly storageOrphanService: StorageOrphanService,
  ) {
    super()
  }

  async process(_job: Job) {
    return await this.storageOrphanService.sweep()
  }
}
