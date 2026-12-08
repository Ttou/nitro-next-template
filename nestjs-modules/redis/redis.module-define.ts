import type { RedisModuleOptions } from './redis.interface'
import { ConfigurableModuleBuilder } from '@nestjs/common'

/**
 * 通过 ConfigurableModuleBuilder 为 Redis 模块生成 register / registerAsync 能力。
 */

export interface RedisModuleExtras {
  /** 是否注册为全局模块，默认 false */
  isGlobal?: boolean
}

/** ConfigurableModuleClass 提供动态模块方法，MODULE_OPTIONS_TOKEN 用于注入解析后的配置 */
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN }
  = new ConfigurableModuleBuilder<RedisModuleOptions>()
    .setFactoryMethodName('createRedisOptions')
    .setExtras<RedisModuleExtras>(
      {
        isGlobal: false,
      },
      (definition, extras) => ({
        ...definition,
        global: extras.isGlobal,
      }),
    )
    .build()
