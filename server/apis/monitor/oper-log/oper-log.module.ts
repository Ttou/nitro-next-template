/**
 * 操作日志模块。
 */
import { Module } from '@nestjs/common'
import { MonitorOperLogController } from './oper-log.controller'
import { MonitorOperLogService } from './oper-log.service'

@Module({
  controllers: [MonitorOperLogController],
  providers: [MonitorOperLogService],
})
/** 提供操作日志查询、清理与导出接口 */
export class MonitorOperLogModule {}
