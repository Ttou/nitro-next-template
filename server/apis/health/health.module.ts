/**
 * 健康检查模块，注册 Terminus 与自定义健康指示器。
 */
import { Module } from '@nestjs/common'
import { TerminusModule } from '@nestjs/terminus'
import { HttpHealthIndicator, QueueHealthIndicator, S3HealthIndicator } from '~server/customs'
import { HealthController } from './health.controller'

@Module({
  imports: [
    TerminusModule.forRoot(),
  ],
  controllers: [HealthController],
  providers: [HttpHealthIndicator, QueueHealthIndicator, S3HealthIndicator],
})
/** 提供健康检查接口 */
export class HealthModule {}
