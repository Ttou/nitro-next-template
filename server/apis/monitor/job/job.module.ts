/**
 * 定时任务模块。
 */
import { Module } from '@nestjs/common'
import { MonitorJobController } from './job.controller'
import { MonitorJobService } from './job.service'

@Module({
  controllers: [MonitorJobController],
  providers: [MonitorJobService],
})
/** 提供定时任务维护与执行接口 */
export class MonitorJobModule {}
