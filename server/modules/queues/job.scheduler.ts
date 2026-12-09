import type { OnApplicationBootstrap } from '@nestjs/common'
import type { IJobQueueData } from './job.types'
import { EntityManager } from '@mikro-orm/mysql'
import { InjectQueue } from '@nestjs/bullmq'
import { Injectable, Logger } from '@nestjs/common'
import { Queue } from 'bullmq'
import { SysJobEntity } from '~db/entities'
import { JobTriggerTypeEnum, YesOrNoEnum } from '~shared/enums'
import { QueueNameEnum } from './queues.constant'

/** 调度器 ID 前缀：清理 Redis 中无对应任务的遗留排期时以此为界 */
const SCHEDULER_PREFIX = 'job-'

type ISchedulableJob = Pick<SysJobEntity, 'id' | 'jobKey' | 'cronExpression'>

/**
 * 定时任务调度：数据库为调度真相来源，BullMQ Job Scheduler 只承载排期。
 *
 * 启动、增删改、启停与手动执行都经由此服务，保证 Redis 中的调度器与 sys_job 一致。
 */
@Injectable()
export class JobSchedulerService implements OnApplicationBootstrap {
  private readonly logger = new Logger(JobSchedulerService.name)

  constructor(
    @InjectQueue(QueueNameEnum.JOB) private readonly queue: Queue<IJobQueueData>,
    private readonly em: EntityManager,
  ) {}

  /** 启动时先对齐调度器，再让 Worker 开始消费 */
  async onApplicationBootstrap() {
    await this.syncAll()
  }

  private schedulerId(jobId: string) {
    return `${SCHEDULER_PREFIX}${jobId}`
  }

  /** 注册或覆盖调度器；ID 固定为任务主键，重启与多实例不会叠加 */
  async schedule(job: ISchedulableJob) {
    await this.queue.upsertJobScheduler(
      this.schedulerId(job.id),
      { pattern: job.cronExpression },
      {
        name: job.jobKey,
        data: {
          jobId: job.id,
          triggerType: JobTriggerTypeEnum.AUTO,
        } satisfies IJobQueueData,
      },
    )
  }

  async unschedule(jobId: string) {
    await this.queue.removeJobScheduler(this.schedulerId(jobId))
  }

  /** 手动触发：立即入队，执行记录由 Worker 落库 */
  async runNow(job: Pick<SysJobEntity, 'id' | 'jobKey'>, triggerBy: string) {
    await this.queue.add(job.jobKey, {
      jobId: job.id,
      triggerType: JobTriggerTypeEnum.MANUAL,
      triggerBy,
    } satisfies IJobQueueData)
  }

  /**
   * 启动时对齐调度器：启用任务全部注册，Redis 中多余的任务级调度器清理掉。
   *
   * 单个任务注册失败只记录日志，不阻断应用启动；下一次修改或重启会再次对齐。
   */
  async syncAll() {
    const em = this.em.fork()
    const enabledJobs = await em.find(SysJobEntity, {
      isDelete: YesOrNoEnum.NO,
      isAvailable: YesOrNoEnum.YES,
    })

    const desiredIds = new Set(enabledJobs.map(job => this.schedulerId(job.id)))

    for (const job of enabledJobs) {
      try {
        await this.schedule(job)
      }
      catch (error) {
        this.logger.error(`注册定时任务失败：${job.jobKey}`, error instanceof Error
          ? error.stack
          : String(error))
      }
    }

    const schedulers = await this.queue.getJobSchedulers(0, -1, true)

    for (const scheduler of schedulers) {
      if (!scheduler.key.startsWith(SCHEDULER_PREFIX) || desiredIds.has(scheduler.key)) {
        continue
      }

      try {
        await this.queue.removeJobScheduler(scheduler.key)
        this.logger.warn(`已移除无对应任务的调度器：${scheduler.key}`)
      }
      catch (error) {
        this.logger.error(`移除遗留调度器失败：${scheduler.key}`, error instanceof Error
          ? error.stack
          : String(error))
      }
    }

    this.logger.log(`定时任务同步完成：启用 ${enabledJobs.length} 个`)
  }
}
