/**
 * 缓存监控模块。
 */
import { Module } from '@nestjs/common'
import { MonitorCacheController } from './cache.controller'
import { MonitorCacheService } from './cache.service'

@Module({
  controllers: [MonitorCacheController],
  providers: [MonitorCacheService],
})
/** 提供缓存浏览与清理接口 */
export class MonitorCacheModule {}
