/**
 * 服务监控模块。
 */
import { Module } from '@nestjs/common'
import { MonitorServerController } from './server.controller'
import { MonitorServerService } from './server.service'

@Module({
  controllers: [MonitorServerController],
  providers: [MonitorServerService],
})
/** 提供服务运行状态查询接口 */
export class MonitorServerModule {}
