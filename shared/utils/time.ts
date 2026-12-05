import type { StringValue } from 'ms'
import dayjs from 'dayjs'
import ms from 'ms'

/**
 * 解析 vercel/ms 时间
 *
 * `ms()` 对非法输入返回 `undefined`，直接参与运算会得到 NaN 并被当成合法值写入缓存 TTL。
 * 这里显式失败，避免错误配置静默生效。
 * @param type
 * @param value
 */
export function parseMs(type: 'milliseconds' | 'seconds', value: StringValue) {
  const parsed = ms(value)

  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) {
    throw new TypeError(`无法解析时间：${String(value)}`)
  }

  if (type === 'seconds') {
    return parsed / 1000
  }
  return parsed
}

/**
 * 获取 Unix 时间戳
 * @param type
 * @param value
 */
export function getUnixTimestamp(type: 'milliseconds' | 'seconds', value: dayjs.ConfigType = new Date()) {
  if (type === 'seconds') {
    return dayjs(value).unix()
  }
  return dayjs(value).valueOf()
}

/**
 * 日期格式化
 * @param date 日期
 * @param template 格式
 */
export function formatTime(date: dayjs.ConfigType, template = 'YYYY-MM-DD HH:mm:ss') {
  return dayjs(date).format(template)
}

/**
 * 延迟执行
 * @param ms 毫秒
 */
export function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}
