import { Module } from '@nestjs/common'
import { ConfigurableModuleClass } from './captcha.module-define'
import { CaptchaService } from './captcha.service'

/**
 * 验证码模块：提供 CaptchaService，
 * 通过 forRoot / forRootAsync 传入 Redis 实例及键前缀、有效期等配置
 */
@Module({
  providers: [CaptchaService],
  exports: [CaptchaService],
})
export class CaptchaModule extends ConfigurableModuleClass {}
