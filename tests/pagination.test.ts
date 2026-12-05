import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { MAX_PAGE_SIZE, pageReqSchema, pageResSchema } from '~shared/dtos/page'

describe('分页请求', () => {
  const schema = pageReqSchema()

  it('缺省时使用真实默认值', () => {
    expect(schema.parse({})).toEqual({ page: 1, pageSize: 20 })
  })

  it('字符串数字会被转换为数字', () => {
    expect(schema.parse({ page: '2', pageSize: '30' })).toEqual({ page: 2, pageSize: 30 })
  })

  it('页长超过上限时返回明确提示', () => {
    const result = schema.safeParse({ pageSize: MAX_PAGE_SIZE + 1 })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe(`页长不能超过${MAX_PAGE_SIZE}`)
  })

  it('页码与页长必须为正整数', () => {
    expect(schema.safeParse({ page: 0 }).success).toBe(false)
    expect(schema.safeParse({ pageSize: -1 }).success).toBe(false)
    expect(schema.safeParse({ pageSize: 1.5 }).success).toBe(false)
  })
})

describe('分页响应', () => {
  it('按传入的条目 schema 校验 data 数组', () => {
    const schema = pageResSchema('ITestPageResDto', z.object({
      id: z.string(),
    }))
    const data = {
      page: 1,
      pageSize: 20,
      total: 1,
      data: [
        { id: '1' },
      ],
    }

    expect(schema.parse(data)).toEqual(data)
    expect(schema.safeParse({
      ...data,
      data: [
        { id: 1 },
      ],
    }).success).toBe(false)
  })
})
