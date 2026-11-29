import { Module } from '@nestjs/common'
import { MonitorOperLogController } from './oper-log.controller'
import { MonitorOperLogService } from './oper-log.service'

@Module({
  controllers: [MonitorOperLogController],
  providers: [MonitorOperLogService],
})
export class MonitorOperLogModule {}
