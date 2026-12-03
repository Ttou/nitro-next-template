/**
 * 浏览器遥测代理模块：接收前端 OTLP 数据并转发到 OpenObserve。
 */
import { Module } from '@nestjs/common'
import { TelemetryController } from './telemetry.controller'

@Module({
  controllers: [TelemetryController],
})
/** 提供前端遥测接收接口 */
export class TelemetryModule {}
