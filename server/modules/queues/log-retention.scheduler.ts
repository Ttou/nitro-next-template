import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import type { Queue } from 'bullmq'
import type { Subject, Subscription } from 'rxjs'
import type { IConfig } from '~server/config'
import { InjectQueue } from '@nestjs/bullmq'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { CONFIG_CHANGES, ConfigService } from '~server/config'
import { parseMs } from '~shared/utils'
import { QueueNameEnum } from './queues.constant'

/**
 * 调度器 ID
 *
 * `upsertJobScheduler` 按 ID 覆盖，多实例部署或重启都不会叠加出重复任务。
 */
const SCHEDULER_ID = 'log-retention-sweep'

/**
 * 注册日志自动清理的定时任务
 *
 * 只在 log-retention.enabled=true 时注册；间隔取 log-retention.every。
 * 订阅配置热更新后按新值重新对齐排期，无需重启。
 */
@Injectable()
export class LogRetentionScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(LogRetentionScheduler.name)
  private subscription?: Subscription

  constructor(
    @InjectQueue(QueueNameEnum.LOG_RETENTION) private readonly queue: Queue,
    private readonly configService: ConfigService,
    @Inject(CONFIG_CHANGES) private readonly changes: Subject<IConfig>,
  ) {}

  async onApplicationBootstrap() {
    await this.sync()

    this.subscription = this.changes.subscribe(() => void this.sync())
  }

  onModuleDestroy(): void {
    this.subscription?.unsubscribe()
  }

  private async sync() {
    const { enabled, every, retentionDays } = this.configService
      .getOrThrow<IConfig['log-retention']>('log-retention')

    if (!enabled) {
      // 调度器存在 Redis 里，关掉开关后不会自动消失，这里顺手清掉遗留的排期
      const removed = await this.queue.removeJobScheduler(SCHEDULER_ID)

      this.logger.log(
        removed
          ? '日志自动清理未启用，已移除遗留的定时任务'
          : '日志自动清理未启用，跳过定时任务注册',
      )
      return
    }

    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      {
        every: parseMs('milliseconds', every),
      },
      {
        name: 'sweep',
      },
    )

    this.logger.log(
      `日志自动清理已注册：每 ${every} 执行一次，保留 ${retentionDays} 天`,
    )
  }
}
