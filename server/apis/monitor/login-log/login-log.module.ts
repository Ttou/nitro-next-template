/**
 * 登录日志模块。
 */
import { Module } from '@nestjs/common'
import { MonitorLoginLogController } from './login-log.controller'
import { MonitorLoginLogService } from './login-log.service'

@Module({
  controllers: [MonitorLoginLogController],
  providers: [MonitorLoginLogService],
})
/** 提供登录日志查询、清理与导出接口 */
export class MonitorLoginLogModule {}
