import { getRandomValues } from 'node:crypto'
import { bcrypt, bcryptVerify } from 'hash-wasm'

/** 与 Nest HashService 的开发配置一致：16 字节随机盐、成本因子 10 */
const COST_FACTOR = 10

export function bcryptCrypto(value: string) {
  return bcrypt({
    password: value,
    salt: getRandomValues(new Uint8Array(16)),
    costFactor: COST_FACTOR,
  })
}

export const verifyBcrypt = bcryptVerify
