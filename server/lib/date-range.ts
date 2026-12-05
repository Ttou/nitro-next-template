import type { AnyColumn, SQL } from 'drizzle-orm'
import { env } from 'node:process'
import { and, gte, lte } from 'drizzle-orm'
import { DAY_IN_MS } from '~server/core/constants'

/**
 * 列表时间筛选的解析规则
 *
 * 前端 date-picker 发的是无时区偏移的墙上时间（如 `2026-12-05 10:00:00`），
 * `new Date()` 会按**进程本地时区**解析：开发机是 Asia/Shanghai 时看着正常，
 * 容器里是 UTC 就整体偏 8 小时。这里把解析时区固定下来，与
 * `drizzle.connection.timezone`（mysql2 读写 datetime 用的时区）共用同一个环境变量，
 * 使查询结果不再依赖进程时区。
 */

/** 未显式配置时的解析时区，与 docker-compose 中 MySQL 的时区一致 */
const DEFAULT_TIMEZONE_OFFSET = '+08:00'

const OFFSET_PATTERN = /^[+-]\d{2}:\d{2}$/

/** 结尾已带 Z 或 ±HH:MM 的文本按自带偏移解析 */
const HAS_OFFSET_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** 解析时区偏移，非法值回落到默认值 */
export function resolveTimezoneOffset(): string {
  const raw = env.DB_TIMEZONE?.trim()

  return raw && OFFSET_PATTERN.test(raw)
    ? raw
    : DEFAULT_TIMEZONE_OFFSET
}

/**
 * 把筛选文本转成 Date
 *
 * - 带偏移（`Z` / `+08:00`）的按自带偏移解析；
 * - 无偏移的墙上时间按 {@link resolveTimezoneOffset} 解析；
 * - 纯日期的结束边界补到当天最后一毫秒，否则 `endTime=2026-12-05` 会漏掉整天。
 */
export function parseFilterTime(value: string, boundary: 'begin' | 'end'): Date {
  const text = value.trim().replace(' ', 'T')
  const hasOffset = HAS_OFFSET_PATTERN.test(text)
  const isDateOnly = DATE_ONLY_PATTERN.test(text)
  const date = new Date(hasOffset
    ? text
    : `${isDateOnly
      ? `${text}T00:00:00`
      : text}${resolveTimezoneOffset()}`)

  if (Number.isNaN(date.getTime())) {
    throw new TypeError(`无法解析时间：${value}`)
  }

  if (boundary === 'end' && !hasOffset && isDateOnly) {
    return new Date(date.getTime() + DAY_IN_MS - 1)
  }

  return date
}

/**
 * 列表时间区间筛选：beginTime 存在时按 [begin, end] 生成条件。
 *
 * 只传 endTime 时保持原有行为（忽略），由调用方决定是否需要此语义。
 */
export function buildTimeRangeCondition(
  column: AnyColumn,
  beginTime?: string,
  endTime?: string,
): SQL | undefined {
  if (!beginTime) {
    return undefined
  }

  return and(
    gte(column, parseFilterTime(beginTime, 'begin')),
    endTime
      ? lte(column, parseFilterTime(endTime, 'end'))
      : undefined,
  )
}
