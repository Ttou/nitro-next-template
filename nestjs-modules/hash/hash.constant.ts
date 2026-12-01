import type { HashModuleOptions } from './hash.interface'
import { getRandomValues } from 'node:crypto'

/**
 * 哈希模块的默认配置与随机盐生成。
 */

/** 默认不覆盖 hash-wasm 的 bcrypt 参数，由调用方按需配置 */
export const defaultOptions: Partial<HashModuleOptions> = {}

/** 生成 16 字节密码学随机盐，供需要自定义盐的场景使用 */
export function genSalt() {
  const str = new Uint8Array(16)
  return getRandomValues(str)
}
