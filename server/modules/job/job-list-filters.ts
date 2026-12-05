import type { SQL } from 'drizzle-orm'
import type { IFindMonitorJobLogPageReqDto, IFindMonitorJobPageReqDto } from '~shared/dtos'
import { and, eq, like, sql } from 'drizzle-orm'
import { sysJob, sysJobLog } from '~db/schema'
import { buildTimeRangeCondition } from '~server/lib/date-range'
import { YesOrNoEnum } from '~shared/enums'

type IFilter<T> = Omit<T, 'page' | 'pageSize'>

export function buildJobCondition(filter: IFilter<IFindMonitorJobPageReqDto>): SQL {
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
    buildTimeRangeCondition(sysJob.createdAt, beginTime, endTime),
    eq(sysJob.isDelete, YesOrNoEnum.NO),
  ) ?? sql`true`
}

export function buildJobLogCondition(filter: IFilter<IFindMonitorJobLogPageReqDto>): SQL {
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
    buildTimeRangeCondition(sysJobLog.startedAt, beginTime, endTime),
  ) ?? sql`true`
}
