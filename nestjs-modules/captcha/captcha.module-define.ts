import type { InjectionToken } from '@nestjs/common'
import type { CaptchaModuleOptions } from './captcha.interface'
import { ConfigurableModuleBuilder } from '@nestjs/common'
import { CAPTCHA_REDIS } from './captcha.constant'

/**
 * 通过 ConfigurableModuleBuilder 为验证码模块生成 forRoot / forRootAsync 能力。
 */

export interface CaptchaModuleExtras {
  /** 是否注册为全局模块，默认 false */
  isGlobal?: boolean
  /** 外部已注册的 Redis 实例 token，提供后会被别名到 CAPTCHA_REDIS */
  redisToken?: InjectionToken
}

/** ConfigurableModuleClass 提供动态模块方法，MODULE_OPTIONS_TOKEN 用于注入解析后的配置 */
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN }
  = new ConfigurableModuleBuilder<CaptchaModuleOptions>()
    .setFactoryMethodName('createCaptchaOptions')
    .setExtras<CaptchaModuleExtras>(
      {
        isGlobal: false,
      },
      (definition, extras) => ({
        ...definition,
        global: extras.isGlobal,
        providers: [
          ...(definition.providers ?? []),
          ...(extras.redisToken
            ? [
                { provide: CAPTCHA_REDIS, useExisting: extras.redisToken },
              ]
            : []),
        ],
      }),
    )
    .build()
