import { Module } from '@nestjs/common'
import { MonitorServerController } from './server.controller'
import { MonitorServerService } from './server.service'

@Module({
  controllers: [MonitorServerController],
  providers: [MonitorServerService],
})
export class MonitorServerModule {}
