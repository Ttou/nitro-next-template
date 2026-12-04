import { Module } from '@nestjs/common'
import { SystemConfigService } from './config.service'

/**
 * 系统配置模块：注册配置服务（供导入任务消费），接口已迁移至 h3
 */
@Module({
  providers: [SystemConfigService],
  exports: [SystemConfigService],
})
export class SystemConfigModule {}
