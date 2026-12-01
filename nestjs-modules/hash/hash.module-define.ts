import type { HashModuleOptions } from './hash.interface'
import { ConfigurableModuleBuilder } from '@nestjs/common'

/**
 * 通过 ConfigurableModuleBuilder 为哈希模块生成 forRoot / forRootAsync 能力。
 */

export interface HashModuleExtras {
  /** 是否注册为全局模块，默认 false */
  isGlobal?: boolean
}

/** ConfigurableModuleClass 提供动态模块方法，MODULE_OPTIONS_TOKEN 用于注入解析后的配置 */
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN }
  = new ConfigurableModuleBuilder<HashModuleOptions>()
    .setFactoryMethodName('createHashOptions')
    .setExtras<HashModuleExtras>(
      {
        isGlobal: false,
      },
      (definition, extras) => ({
        ...definition,
        global: extras.isGlobal,
      }),
    )
    .build()
