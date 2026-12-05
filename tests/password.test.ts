import { describe, expect, it } from 'vitest'
import { passwordText } from '~shared/dtos/zod'

describe('密码强度校验', () => {
  const schema = passwordText()

  it('至少包含三类字符且长度合规时通过', () => {
    expect(schema.safeParse('Abc12345').success).toBe(true)
    expect(schema.safeParse('Abc123!@').success).toBe(true)
  })

  it('少于 8 位时提示长度错误', () => {
    expect(schema.safeParse('Ab1!').error?.issues[0]?.message).toBe('密码长度不能少于8位')
  })

  it('超过 32 位时提示长度错误', () => {
    const value = `Aa1${'x'.repeat(30)}`
    expect(value).toHaveLength(33)
    expect(schema.safeParse(value).error?.issues[0]?.message).toBe('密码长度不能超过32位')
  })

  it('包含空白字符时拒绝', () => {
    expect(schema.safeParse('Abc 12345').error?.issues[0]?.message).toBe('密码不能包含空白字符')
  })

  it('字符种类不足三类时拒绝', () => {
    expect(schema.safeParse('abc12345').error?.issues[0]?.message)
      .toBe('密码需包含大写字母、小写字母、数字、特殊字符中的至少三类')
  })

  it('空值提示不能为空', () => {
    expect(schema.safeParse('').error?.issues[0]?.message).toBe('密码不能为空')
  })
})
