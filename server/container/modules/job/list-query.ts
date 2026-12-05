import type { SQL } from 'drizzle-orm'
import type { FindMonitorJobLogPageReqDto, FindMonitorJobPageReqDto } from '~shared/dtos'
import { and, eq, gte, like, lte, sql } from 'drizzle-orm'
import { sysJob, sysJobLog } from '~db/schema'
import { parseFilterTime } from '~server/lib/date-range'
import { YesOrNoEnum } from '~shared/enums'

type Filter<T> = Omit<T, 'page' | 'pageSize'>

export function buildJobCondition(filter: Filter<FindMonitorJobPageReqDto>): SQL {
  const { jobName, jobKey, isAvailable, beginTime, endTime } = filter

  return and(
    jobName
      ? like(sysJob.jobName, `%${jobName}%`)
      : undefined,
    jobKey
      ? like(sysJob.jobKey, `%${jobKey}%`)
      : undefined,
    isAvailable
      ? eq(sysJob.isAvailable, isAvailable)
      : undefined,
    beginTime
      ? and(gte(sysJob.createdAt, parseFilterTime(beginTime, 'begin')), endTime
          ? lte(sysJob.createdAt, parseFilterTime(endTime, 'end'))
          : undefined)
      : undefined,
    eq(sysJob.isDelete, YesOrNoEnum.NO),
  ) ?? sql`true`
}

export function buildJobLogCondition(filter: Filter<FindMonitorJobLogPageReqDto>): SQL {
  const { jobName, jobKey, triggerType, status, beginTime, endTime } = filter

  return and(
    jobName
      ? like(sysJobLog.jobName, `%${jobName}%`)
      : undefined,
    jobKey
      ? like(sysJobLog.jobKey, `%${jobKey}%`)
      : undefined,
    triggerType
      ? eq(sysJobLog.triggerType, triggerType)
      : undefined,
    status
      ? eq(sysJobLog.status, status)
      : undefined,
    beginTime
      ? and(gte(sysJobLog.startedAt, parseFilterTime(beginTime, 'begin')), endTime
          ? lte(sysJobLog.startedAt, parseFilterTime(endTime, 'end'))
          : undefined)
      : undefined,
  ) ?? sql`true`
}
