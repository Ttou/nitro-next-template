/**
 * 仪表盘模块。
 */
import { Module } from '@nestjs/common'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'

@Module({
  controllers: [DashboardController],
  providers: [DashboardService],
})
/** 提供仪表盘统计接口 */
export class DashboardModule {}
