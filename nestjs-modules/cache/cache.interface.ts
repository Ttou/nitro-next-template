import type { ConfigurableModuleOptionsFactory } from '@nestjs/common'
import type { StringValue } from 'ms'

/**
 * 缓存模块的配置与异步工厂类型定义。
 */

export interface CacheModuleOptions {
  /** 键前缀，实际写入 Redis 的键为 `keyPrefix:key` */
  keyPrefix?: string
  /** 默认过期时间，支持 ms 库的字符串格式，如 1h、30m */
  expire?: StringValue
}

export interface CacheModuleOptionsFactory extends ConfigurableModuleOptionsFactory<CacheModuleOptions, 'createCacheOptions'> {}
