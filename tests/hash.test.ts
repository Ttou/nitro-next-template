import { describe, expect, it } from 'vitest'
import { bcryptCrypto, verifyBcrypt } from '~server/lib/hash'

describe('bcrypt 密码哈希', () => {
  it('生成可校验的 bcrypt 哈希，错误密码校验失败', async () => {
    const hash = await bcryptCrypto('Secret123!')

    expect(hash).toMatch(/^\$2[aby]\$\d{2}\$/)
    await expect(verifyBcrypt({ password: 'Secret123!', hash })).resolves.toBe(true)
    await expect(verifyBcrypt({ password: 'Wrong123!', hash })).resolves.toBe(false)
  })
})
