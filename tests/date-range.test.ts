import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseFilterTime, resolveTimezoneOffset } from '~server/lib/date-range'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('resolveTimezoneOffset', () => {
  it('未配置时使用默认 +08:00', () => {
    vi.stubEnv('DB_TIMEZONE', '')
    expect(resolveTimezoneOffset()).toBe('+08:00')
  })

  it('接受合法的 ±HH:MM 偏移', () => {
    vi.stubEnv('DB_TIMEZONE', ' +05:30 ')
    expect(resolveTimezoneOffset()).toBe('+05:30')
  })

  it('非法偏移回落到默认值', () => {
    vi.stubEnv('DB_TIMEZONE', '8:00')
    expect(resolveTimezoneOffset()).toBe('+08:00')
  })
})

describe('parseFilterTime', () => {
  it('无偏移的墙上时间按配置时区解析', () => {
    vi.stubEnv('DB_TIMEZONE', '+08:00')
    expect(parseFilterTime('2026-12-05 10:00:00', 'begin').toISOString()).toBe('2026-12-05T02:00:00.000Z')
  })

  it('纯日期的结束边界补到当天最后一毫秒', () => {
    vi.stubEnv('DB_TIMEZONE', '+08:00')
    expect(parseFilterTime('2026-12-05', 'end').toISOString()).toBe('2026-12-05T15:59:59.999Z')
  })

  it('自带时区偏移的文本按自身偏移解析', () => {
    vi.stubEnv('DB_TIMEZONE', '+08:00')
    expect(parseFilterTime('2026-12-05T10:00:00Z', 'begin').toISOString()).toBe('2026-12-05T10:00:00.000Z')
  })

  it('非法时间抛出 TypeError', () => {
    expect(() => parseFilterTime('not-a-date', 'begin')).toThrow(TypeError)
    expect(() => parseFilterTime('not-a-date', 'begin')).toThrow('无法解析时间：not-a-date')
  })
})
