import { describe, expect, it } from 'vitest'
import { toRecipients } from '~server/lib/mail/recipients'

describe('toRecipients', () => {
  it('单个地址转为数组', () => {
    expect(toRecipients('a@example.com')).toEqual(['a@example.com'])
  })

  it('数组保持原值', () => {
    const value = ['a@example.com', 'b@example.com']
    expect(toRecipients(value)).toBe(value)
  })

  it('undefined 保持 undefined', () => {
    expect(toRecipients(undefined)).toBeUndefined()
  })
})
