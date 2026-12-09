/**
 * 调度日志模块。
 */
import { Module } from '@nestjs/common'
import { MonitorJobLogController } from './job-log.controller'
import { MonitorJobLogService } from './job-log.service'

@Module({
  controllers: [MonitorJobLogController],
  providers: [MonitorJobLogService],
})
/** 提供调度日志查询与清理接口 */
export class MonitorJobLogModule {}
