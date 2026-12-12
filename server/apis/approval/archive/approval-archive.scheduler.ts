import type { OnApplicationBootstrap } from '@nestjs/common'
import type { Queue } from 'bullmq'
import { InjectQueue } from '@nestjs/bullmq'
import { Injectable, Logger } from '@nestjs/common'
import { QueueNameEnum } from '~server/modules/queues'

/** 调度器 ID：`upsertJobScheduler` 按 ID 覆盖，多实例部署或重启都不会叠加出重复任务 */
const SCHEDULER_ID = 'approval-archive-sweep'
/** 每 24 小时执行一次；是否真正清理由保留天数配置决定 */
const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000

/**
 * 审批数据归档清理调度器。
 *
 * 只负责注册每日任务，开关与保留天数由 `sys.approval.archiveRetentionDays` 控制，
 * 运维改配置后无需重启。
 */
@Injectable()
export class ApprovalArchiveScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(ApprovalArchiveScheduler.name)

  constructor(
    @InjectQueue(QueueNameEnum.APPROVAL_ARCHIVE) private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      {
        every: SWEEP_INTERVAL_MS,
      },
      {
        name: 'sweep',
      },
    )

    this.logger.log('审批数据归档清理已注册：每 24 小时执行一次，保留天数取 sys.approval.archiveRetentionDays')
  }
}
