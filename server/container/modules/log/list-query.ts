import type { SQL } from 'drizzle-orm'
import type { FindMonitorLoginLogPageReqDto, FindMonitorOperLogPageReqDto } from '~shared/dtos'
import { and, eq, gte, like, lte, sql } from 'drizzle-orm'
import { sysLoginLog, sysOperLog } from '~db/schema'

/** 日志列表与导出共用的筛选条件，避免两个接口各维护一份 */

type Filter<T> = Omit<T, 'page' | 'pageSize'>

export function buildLoginLogCondition(filter: Filter<FindMonitorLoginLogPageReqDto>): SQL {
  const { userName, beginTime, endTime } = filter

  return and(
    userName
      ? like(sysLoginLog.userName, `%${userName}%`)
      : undefined,
    beginTime
      ? and(gte(sysLoginLog.operateTime, new Date(beginTime)), endTime
          ? lte(sysLoginLog.operateTime, new Date(endTime))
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
      ? and(gte(sysOperLog.operateTime, new Date(beginTime)), endTime
          ? lte(sysOperLog.operateTime, new Date(endTime))
          : undefined)
      : undefined,
  ) ?? sql`true`
}
