import { describe, expect, it } from 'vitest'
import { ErrorEnum } from '~server/core/constants/enums'
import { assertValidCron, nextRunAt } from '~server/lib/cron'

describe('cron 表达式', () => {
  it('合法表达式通过校验', () => {
    expect(() => assertValidCron('*/5 * * * *')).not.toThrow()
  })

  it('非法表达式抛出 400 并返回业务提示', () => {
    expect(() => assertValidCron('not-a-cron')).toThrow()
    try {
      assertValidCron('not-a-cron')
    }
    catch (error) {
      expect((error as { status?: number }).status).toBe(400)
      expect((error as Error).message).toBe(ErrorEnum.label(ErrorEnum.JOB_CRON_INVALID_ERROR))
    }
  })

  it('计算下次执行时间，非法表达式返回 undefined', () => {
    const next = nextRunAt('*/5 * * * *')
    expect(next).toBeInstanceOf(Date)
    expect(next!.getTime()).toBeGreaterThan(Date.now())
    expect(nextRunAt('not-a-cron')).toBeUndefined()
  })
})
