/**
 * 在线用户模块。
 */
import { Module } from '@nestjs/common'
import { MonitorOnlineController } from './online.controller'
import { MonitorOnlineService } from './online.service'

@Module({
  controllers: [MonitorOnlineController],
  providers: [MonitorOnlineService],
})
/** 提供在线用户查询与强制下线接口 */
export class MonitorOnlineModule {}
