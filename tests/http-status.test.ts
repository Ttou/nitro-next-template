import { describe, expect, it } from 'vitest'
import { resolveErrorStatus, resolveResponseStatus } from '~server/lib/http-status'

describe('resolveErrorStatus', () => {
  it('优先读取 status，其次 statusCode', () => {
    expect(resolveErrorStatus({ status: 404 })).toBe(404)
    expect(resolveErrorStatus({ statusCode: 422 })).toBe(422)
    expect(resolveErrorStatus({ status: 400, statusCode: 500 })).toBe(400)
  })

  it('缺失或非数字时使用 fallback', () => {
    expect(resolveErrorStatus({ status: '500' })).toBe(500)
    expect(resolveErrorStatus(undefined)).toBe(500)
    expect(resolveErrorStatus({}, 503)).toBe(503)
  })
})

describe('resolveResponseStatus', () => {
  it('保留 4xx / 5xx', () => {
    expect(resolveResponseStatus({ status: 418 })).toBe(418)
    expect(resolveResponseStatus({ status: 599 })).toBe(599)
  })

  it('其余状态一律按 500 返回', () => {
    expect(resolveResponseStatus({ status: 200 })).toBe(500)
    expect(resolveResponseStatus({ status: 600 })).toBe(500)
    expect(resolveResponseStatus(undefined)).toBe(500)
  })
})
