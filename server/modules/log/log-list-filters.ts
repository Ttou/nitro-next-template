import type { SQL } from 'drizzle-orm'
import type { FindMonitorLoginLogPageReqDto, FindMonitorOperLogPageReqDto } from '~shared/dtos'
import { and, eq, gte, like, lte, sql } from 'drizzle-orm'
import { sysLoginLog, sysOperLog } from '~db/schema'
import { parseFilterTime } from '~server/lib/date-range'

/** 日志列表与导出共用的筛选条件，避免两个接口各维护一份 */

type Filter<T> = Omit<T, 'page' | 'pageSize'>

export function buildLoginLogCondition(filter: Filter<FindMonitorLoginLogPageReqDto>): SQL {
  const { userName, beginTime, endTime } = filter

  return and(
    userName
      ? like(sysLoginLog.userName, `%${userName}%`)
      : undefined,
    beginTime
      ? and(gte(sysLoginLog.operateTime, parseFilterTime(beginTime, 'begin')), endTime
          ? lte(sysLoginLog.operateTime, parseFilterTime(endTime, 'end'))
          : undefined)
      : undefined,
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
    beginTime
      ? and(gte(sysOperLog.operateTime, parseFilterTime(beginTime, 'begin')), endTime
          ? lte(sysOperLog.operateTime, parseFilterTime(endTime, 'end'))
          : undefined)
      : undefined,
  ) ?? sql`true`
}
