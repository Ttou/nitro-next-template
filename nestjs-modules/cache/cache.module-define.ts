import type { InjectionToken } from '@nestjs/common'
import type { CacheModuleOptions } from './cache.interface'
import { ConfigurableModuleBuilder } from '@nestjs/common'
import { CACHE_REDIS } from './cache.constant'

/**
 * 通过 ConfigurableModuleBuilder 为缓存模块生成 forRoot / forRootAsync 能力。
 */

export interface CacheModuleExtras {
  /** 是否注册为全局模块，默认 false */
  isGlobal?: boolean
  /** 外部已注册的 Redis 实例 token，提供后会被别名到 CACHE_REDIS */
  redisToken?: InjectionToken
}

/** ConfigurableModuleClass 提供动态模块方法，MODULE_OPTIONS_TOKEN 用于注入解析后的配置 */
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN }
  = new ConfigurableModuleBuilder<CacheModuleOptions>()
    .setFactoryMethodName('createCacheOptions')
    .setExtras<CacheModuleExtras>(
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
                { provide: CACHE_REDIS, useExisting: extras.redisToken },
              ]
            : []),
        ],
      }),
    )
    .build()
