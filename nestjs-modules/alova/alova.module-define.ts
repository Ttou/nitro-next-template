import type { AlovaModuleOptions } from './alova.interface'
import { ConfigurableModuleBuilder } from '@nestjs/common'

/**
 * 通过 ConfigurableModuleBuilder 为 alova 模块生成 forRoot / forRootAsync 能力。
 */

export interface AlovaModuleExtras {
  /** 是否注册为全局模块，默认 false */
  isGlobal?: boolean
}

/** ConfigurableModuleClass 提供动态模块方法，MODULE_OPTIONS_TOKEN 用于注入解析后的配置 */
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN }
  = new ConfigurableModuleBuilder<AlovaModuleOptions>()
    .setFactoryMethodName('createAlovaOptions')
    .setExtras<AlovaModuleExtras>(
      {
        isGlobal: false,
      },
      (definition, extras) => ({
        ...definition,
        global: extras.isGlobal,
      }),
    )
    .build()
