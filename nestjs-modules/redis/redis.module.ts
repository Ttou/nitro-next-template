import type { RedisModuleOptions } from './redis.interface'
import { Module } from '@nestjs/common'
import { RedisConnection } from './redis.connection'
import { REDIS_CLIENT } from './redis.constant'
import { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } from './redis.module-define'
import { RedisService } from './redis.service'

/**
 * Redis 模块：创建并全局暴露应用统一的 ioredis 连接，
 * 通过 register / registerAsync 传入连接参数，用 `@InjectRedis()` 注入。
 */
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (options: RedisModuleOptions) => new RedisConnection(options),
      inject: [MODULE_OPTIONS_TOKEN],
    },
    RedisService,
  ],
  exports: [REDIS_CLIENT, RedisService],
})
export class RedisModule extends ConfigurableModuleClass {}
