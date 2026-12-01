import type { ConfigurableModuleOptionsFactory } from '@nestjs/common'
import type { BcryptOptions } from 'hash-wasm'

/**
 * 哈希模块的配置与异步工厂类型定义。
 */

export interface HashModuleOptions {
  /** bcrypt 参数（如 cost），password 由 HashService 在运行时传入，此处无需提供 */
  bcrypt?: Omit<BcryptOptions, 'password'>
}

/** forRootAsync 场景下由用户工厂返回配置的接口 */
export interface HashModuleOptionsFactory extends ConfigurableModuleOptionsFactory<HashModuleOptions, 'createHashOptions'> {}
