/**
 * 图形验证码模块。
 */
import { Module } from '@nestjs/common'
import { CaptchaController } from './captcha.controller'

@Module({
  controllers: [CaptchaController],
})
/** 注册图形验证码控制器 */
export class CaptchaModule {}
