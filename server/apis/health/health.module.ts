/**
 * 健康检查模块，探活能力由 @nestjs/terminus 提供。
 */
import { Module } from '@nestjs/common'
import { TerminusModule } from '@nestjs/terminus'
import { HealthController } from './health.controller'
import { RedisHealthIndicator, StorageHealthIndicator, WorkflowHealthIndicator } from './indicators'

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [RedisHealthIndicator, StorageHealthIndicator, WorkflowHealthIndicator],
})
/** 提供存活与就绪检查接口 */
export class HealthModule {}
