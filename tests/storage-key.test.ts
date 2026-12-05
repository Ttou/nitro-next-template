import { describe, expect, it } from 'vitest'
import { buildStorageKey, isManagedStorageKey } from '~server/core/constants/storage'

const UUID_V7 = '0190f2c4-7a3b-7c4d-8e9f-0123456789ab'

describe('对象键生成与识别', () => {
  it('按 visibility/biz/uuid.ext 生成', () => {
    expect(buildStorageKey('public', 'avatars', UUID_V7, '.png')).toBe(`public/avatars/${UUID_V7}.png`)
  })

  it('识别上传接口产出的对象键', () => {
    expect(isManagedStorageKey(`private/documents/${UUID_V7}`)).toBe(true)
    expect(isManagedStorageKey(`public/avatars/${UUID_V7}.webp`)).toBe(true)
  })

  it('拒绝非本系统格式的键', () => {
    expect(isManagedStorageKey(`other/avatars/${UUID_V7}.png`)).toBe(false)
    expect(isManagedStorageKey(`public/unknown/${UUID_V7}.png`)).toBe(false)
    expect(isManagedStorageKey('public/avatars/not-a-uuid.png')).toBe(false)
    expect(isManagedStorageKey(`public/avatars/${UUID_V7}/extra`)).toBe(false)
  })

  it('拒绝非 v7 版本或非 8/9/a/b 变体的 UUID', () => {
    expect(isManagedStorageKey('public/avatars/0190f2c4-7a3b-6c4d-8e9f-0123456789ab.png')).toBe(false)
    expect(isManagedStorageKey('public/avatars/0190f2c4-7a3b-7c4d-7e9f-0123456789ab.png')).toBe(false)
  })
})
