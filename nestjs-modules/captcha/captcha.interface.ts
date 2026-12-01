import type { ConfigurableModuleOptionsFactory } from '@nestjs/common'
import type { StringValue } from 'ms'

/**
 * 验证码模块的配置与异步工厂类型定义。
 */

export interface CaptchaModuleOptions {
  /** 键前缀，实际写入 Redis 的键为 `keyPrefix:captchaId` */
  keyPrefix?: string
  /** 验证码有效期，支持 ms 库的字符串格式 */
  expire?: StringValue
}

/** forRootAsync 场景下由用户工厂返回配置的接口 */
export interface CaptchaModuleOptionsFactory extends ConfigurableModuleOptionsFactory<CaptchaModuleOptions, 'createCaptchaOptions'> {}
