import type { CaptchaModuleOptionsFactory } from '~nestjs-modules/captcha'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * 验证码模块配置工厂（键前缀、有效期），从全局配置读取 `captcha` 命名空间
 */
@Injectable()
export class CaptchaModuleOptions implements CaptchaModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createCaptchaOptions() {
    return this.configService.getOrThrow<IConfig['captcha']>('captcha')
  }
}
