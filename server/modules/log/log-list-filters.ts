import type { SQL } from 'drizzle-orm'
import type { FindMonitorLoginLogPageReqDto, FindMonitorOperLogPageReqDto } from '~shared/dtos'
import { and, eq, like, sql } from 'drizzle-orm'
import { sysLoginLog, sysOperLog } from '~db/schema'
import { buildTimeRangeCondition } from '~server/lib/date-range'

/** 日志列表与导出共用的筛选条件，避免两个接口各维护一份 */

type Filter<T> = Omit<T, 'page' | 'pageSize'>

export function buildLoginLogCondition(filter: Filter<FindMonitorLoginLogPageReqDto>): SQL {
  const { userName, beginTime, endTime } = filter

  return and(
    userName
      ? like(sysLoginLog.userName, `%${userName}%`)
      : undefined,
    buildTimeRangeCondition(sysLoginLog.operateTime, beginTime, endTime),
  ) ?? sql`true`
}

export function buildOperLogCondition(filter: Filter<FindMonitorOperLogPageReqDto>): SQL {
  const { title, operName, businessType, beginTime, endTime } = filter

  return and(
    title
      ? like(sysOperLog.title, `%${title}%`)
      : undefined,
    operName
      ? like(sysOperLog.operName, `%${operName}%`)
      : undefined,
    businessType
      ? eq(sysOperLog.businessType, businessType)
      : undefined,
    buildTimeRangeCondition(sysOperLog.operateTime, beginTime, endTime),
  ) ?? sql`true`
}
