import { Module } from '@nestjs/common'
import { ConfigurableModuleClass } from './cache.module-define'
import { CacheRedisExtendService } from './cache.redis-extend.service'
import { CacheService } from './cache.service'

/**
 * 缓存模块：提供 CacheService 与 CacheRedisExtendService，
 * 通过 forRoot / forRootAsync 传入 Redis 实例及键前缀、过期时间等配置
 */
@Module({
  providers: [CacheService, CacheRedisExtendService],
  exports: [CacheService, CacheRedisExtendService],
})
export class CacheModule extends ConfigurableModuleClass {}
