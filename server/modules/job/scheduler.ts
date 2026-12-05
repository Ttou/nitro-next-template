import type { SysJob } from '~db/schema'
/**
 * 定时任务调度：数据库为调度真相来源，BullMQ Job Scheduler 只承载排期。
 *
 * 启动、增删改、启停与手动执行都经由此模块，保证 Redis 中的调度器与 sys_job 一致。
 */
import type { JobQueueData } from '~server/constants'
import { and, eq } from 'drizzle-orm'
import { sysJob } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { Queues } from '~server/container/infra/queues'
import { createLogger } from '~server/lib/logger'
import { JobTriggerTypeEnum, YesOrNoEnum } from '~shared/enums'

const logger = createLogger('job')

const SCHEDULER_PREFIX = 'job-'

type SchedulableJob = Pick<SysJob, 'id' | 'jobKey' | 'cronExpression'>

export function jobSchedulerId(jobId: string) {
  return `${SCHEDULER_PREFIX}${jobId}`
}

/** 注册或覆盖调度器；ID 固定为任务主键，重启与多实例不会叠加 */
export async function scheduleJob(job: SchedulableJob) {
  await resolve(Queues).job.upsertJobScheduler(
    jobSchedulerId(job.id),
    {
      pattern: job.cronExpression,
    },
    {
      name: job.jobKey,
      data: {
        jobId: job.id,
        triggerType: JobTriggerTypeEnum.AUTO,
      } satisfies JobQueueData,
    },
  )
}

export async function unscheduleJob(jobId: string) {
  await resolve(Queues).job.removeJobScheduler(jobSchedulerId(jobId))
}

/** 手动触发：立即入队，执行记录由 Worker 落库 */
export async function runJobNow(job: Pick<SysJob, 'id' | 'jobKey'>, triggerBy: string) {
  await resolve(Queues).job.add(job.jobKey, {
    jobId: job.id,
    triggerType: JobTriggerTypeEnum.MANUAL,
    triggerBy,
  } satisfies JobQueueData)
}

/**
 * 启动时对齐调度器：启用任务全部注册，Redis 中多余的任务级调度器清理掉。
 *
 * 单个任务注册失败只记录日志，不阻断应用启动；下一次修改或重启会再次对齐。
 */
export async function syncAllJobSchedulers() {
  const enabledJobs = await resolve(Database).client.select({
    id: sysJob.id,
    jobKey: sysJob.jobKey,
    cronExpression: sysJob.cronExpression,
  }).from(sysJob).where(and(
    eq(sysJob.isDelete, YesOrNoEnum.NO),
    eq(sysJob.isAvailable, YesOrNoEnum.YES),
  ))

  const desiredIds = new Set(enabledJobs.map(job => jobSchedulerId(job.id)))

  for (const job of enabledJobs) {
    try {
      await scheduleJob(job)
    }
    catch (error) {
      logger.error({ err: error, jobKey: job.jobKey }, '注册定时任务失败')
    }
  }

  const schedulers = await resolve(Queues).job.getJobSchedulers(0, -1, true)

  for (const scheduler of schedulers) {
    if (!scheduler.key.startsWith(SCHEDULER_PREFIX) || desiredIds.has(scheduler.key)) {
      continue
    }

    try {
      await resolve(Queues).job.removeJobScheduler(scheduler.key)
      logger.warn(`已移除无对应任务的调度器：${scheduler.key}`)
    }
    catch (error) {
      logger.error({ err: error, scheduler: scheduler.key }, '移除遗留调度器失败')
    }
  }

  logger.info(`定时任务同步完成：启用 ${enabledJobs.length} 个`)
}
