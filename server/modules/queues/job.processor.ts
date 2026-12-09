import type { Job } from 'bullmq'
import type { IJobQueueData } from './job.types'
import { EntityManager } from '@mikro-orm/mysql'
import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger } from '@nestjs/common'
import { SysJobEntity } from '~db/entities'
import { JobRunStatusEnum, YesOrNoEnum } from '~shared/enums'
import { JobRunLogService } from './job-log.service'
import { JobTaskService } from './job.tasks'
import { QueueNameEnum } from './queues.constant'

/**
 * 定时任务消费者：按 jobKey 执行内置任务并写入调度日志。
 *
 * 任务失败只记录日志、不向上抛出，避免 BullMQ 重试产生重复执行记录。
 */
@Processor(QueueNameEnum.JOB, { concurrency: 2 })
export class JobProcessor extends WorkerHost {
  private readonly logger = new Logger(JobProcessor.name)

  constructor(
    private readonly em: EntityManager,
    private readonly jobTaskService: JobTaskService,
    private readonly jobRunLogService: JobRunLogService,
  ) {
    super()
  }

  async process(job: Job<IJobQueueData>) {
    const { jobId, triggerType, triggerBy } = job.data
    const record = await this.em.fork().findOne(SysJobEntity, {
      id: jobId,
      isDelete: YesOrNoEnum.NO,
    })

    if (!record) {
      this.logger.warn(`定时任务已删除，跳过执行：${jobId}`)
      return
    }

    const startedAt = new Date()

    try {
      const result = await this.jobTaskService.run(record.jobKey)
      const endedAt = new Date()

      await this.jobRunLogService.write({
        jobId: record.id,
        jobName: record.jobName,
        jobKey: record.jobKey,
        triggerType,
        status: JobRunStatusEnum.SUCCESS,
        triggerBy: triggerBy ?? null,
        startedAt,
        endedAt,
        costTime: endedAt.getTime() - startedAt.getTime(),
        message: result === undefined
          ? null
          : JSON.stringify(result),
        errorMsg: null,
      })
    }
    catch (error) {
      const endedAt = new Date()
      const errorMsg = error instanceof Error
        ? (error.stack ?? error.message)
        : String(error)

      await this.jobRunLogService.write({
        jobId: record.id,
        jobName: record.jobName,
        jobKey: record.jobKey,
        triggerType,
        status: JobRunStatusEnum.FAIL,
        triggerBy: triggerBy ?? null,
        startedAt,
        endedAt,
        costTime: endedAt.getTime() - startedAt.getTime(),
        message: null,
        errorMsg,
      })

      this.logger.error(`定时任务执行失败：${record.jobKey}`, errorMsg)
    }
  }
}
