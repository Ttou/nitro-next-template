import type { Job } from 'bullmq'
import type { JobQueueData } from '~server/constants'
import { Worker } from 'bullmq'
import { and, eq } from 'drizzle-orm'
import { sysJob } from '~db/schema'
import { QueueNameEnum } from '~server/constants'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { Queues } from '~server/container/infra/queues'
import { JobLogService } from '~server/container/modules/job/job-log'
import { findJobTask } from '~server/container/modules/job/tasks'
import { createLogger } from '~server/lib/logger'
import { JobRunStatusEnum, YesOrNoEnum } from '~shared/enums'

const logger = createLogger('job')

const MAX_MESSAGE_LENGTH = 4000
const MAX_ERROR_LENGTH = 8000

function truncate(value: string, maxLength: number) {
  return value.length > maxLength
    ? `${value.slice(0, maxLength)}…`
    : value
}

/** 成功结果转文本摘要；任务无返回值时留空 */
function summarize(result: unknown) {
  if (result === undefined) {
    return undefined
  }

  try {
    return truncate(JSON.stringify(result), MAX_MESSAGE_LENGTH)
  }
  catch {
    return truncate(String(result), MAX_MESSAGE_LENGTH)
  }
}

function formatError(error: unknown) {
  const text = error instanceof Error
    ? error.stack ?? error.message
    : String(error)

  return truncate(text, MAX_ERROR_LENGTH)
}

/** 执行一条任务并落库执行记录，异常继续抛给 BullMQ 标记失败 */
async function executeJob(job: Job<JobQueueData>) {
  const [record] = await resolve(Database).client.select({
    id: sysJob.id,
    jobName: sysJob.jobName,
    jobKey: sysJob.jobKey,
  }).from(sysJob).where(and(
    eq(sysJob.id, job.data.jobId),
    eq(sysJob.isDelete, YesOrNoEnum.NO),
  )).limit(1)

  // 任务已删除时排期可能仍在队列中，直接丢弃
  if (!record) {
    throw new Error(`定时任务不存在或已删除：${job.data.jobId}`)
  }

  const task = findJobTask(job.name)
  const startedAt = new Date()
  const startedAtMs = performance.now()

  try {
    if (!task) {
      throw new Error(`任务处理器不存在：${job.name}`)
    }

    const result = await task.run()
    const endedAt = new Date()

    await resolve(JobLogService).write({
      jobId: record.id,
      jobName: record.jobName,
      jobKey: record.jobKey,
      triggerType: job.data.triggerType,
      status: JobRunStatusEnum.SUCCESS,
      triggerBy: job.data.triggerBy,
      startedAt,
      endedAt,
      costTime: Math.round(performance.now() - startedAtMs),
      message: summarize(result),
    })

    return result
  }
  catch (error) {
    const endedAt = new Date()

    try {
      await resolve(JobLogService).write({
        jobId: record.id,
        jobName: record.jobName,
        jobKey: record.jobKey,
        triggerType: job.data.triggerType,
        status: JobRunStatusEnum.FAIL,
        triggerBy: job.data.triggerBy,
        startedAt,
        endedAt,
        costTime: Math.round(performance.now() - startedAtMs),
        errorMsg: formatError(error),
      })
    }
    catch (logError) {
      logger.error({ err: logError, jobKey: record.jobKey }, '写入执行日志失败')
    }

    throw error
  }
}

/** 定时任务消费者：Concurrency 固定为 1，内置任务偏重，串行执行避免互相挤占 */
export function startJobWorker() {
  const worker = new Worker<JobQueueData>(QueueNameEnum.JOB, executeJob, {
    prefix: resolve(Queues).prefix,
    connection: resolve(Queues).connection,
    concurrency: 1,
  })

  worker.on('failed', (job, error) => {
    logger.error(`任务失败 name=${job?.name ?? '-'} job=${job?.id ?? '-'}: ${error.message}`)
  })

  return worker
}
