import { Module } from '@nestjs/common'
import { SystemConfigController } from './config.controller'
import { SystemConfigService } from './config.service'

/**
 * 系统配置模块：注册配置控制器与服务，并导出服务供其他模块读取配置
 */
@Module({
  controllers: [SystemConfigController],
  providers: [SystemConfigService],
  exports: [SystemConfigService],
})
export class SystemConfigModule {}
