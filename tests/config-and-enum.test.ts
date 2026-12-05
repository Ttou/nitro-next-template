import { describe, expect, it } from 'vitest'
import { CONFIG_VALUE_MASK, maskConfigValue } from '~server/core/constants/config.constant'
import { enumOf } from '~shared/dtos/zod'
import { enumField } from '~shared/utils/zod'

/** 敏感配置（如初始口令）只能在服务端使用，任何响应/导出都必须走掩码 */
describe('配置值掩码', () => {
  it('敏感键替换为掩码且不改动其余字段', () => {
    const row = { configKey: 'sys.user.initPassword', configValue: 'Abc123456!', configName: '账号初始密码' }
    expect(maskConfigValue(row)).toEqual({
      ...row,
      configValue: CONFIG_VALUE_MASK,
    })
  })

  it('普通键原样返回', () => {
    const row = { configKey: 'sys.register.enabled', configValue: '1' }
    expect(maskConfigValue(row)).toBe(row)
  })
})

/**
 * 枚举字段：`enumOf` 与 `enumField` 共用同一套实现，
 * 区别只在是否把提示文案交给调用方。
 */
describe('枚举字段', () => {
  const values = ['a', 'b'] as const

  it('缺省与非法取值分别使用调用方提示', () => {
    const schema = enumOf(values, '取值不正确', '不能为空')

    expect(schema.safeParse(undefined).error?.issues[0]?.message).toBe('不能为空')
    expect(schema.safeParse('c').error?.issues[0]?.message).toBe('取值不正确')
    expect(schema.parse('a')).toBe('a')
  })

  it('未传提示时沿用 zod 默认行为', () => {
    const schema = enumField(values)

    expect(schema.safeParse('a').success).toBe(true)
    expect(schema.safeParse('c').success).toBe(false)
  })

  it('enumOf 与 enumField 对合法值行为一致', () => {
    expect(enumOf(values, '取值不正确').parse('b')).toBe(enumField(values).parse('b'))
  })
})
