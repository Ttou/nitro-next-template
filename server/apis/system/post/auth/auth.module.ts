import { Module } from '@nestjs/common'
import { SystemPostAuthController } from './auth.controller'
import { SystemPostAuthService } from './auth.service'

/**
 * 系统岗位权限模块：注册岗位-用户分配接口与服务
 */
@Module({
  controllers: [SystemPostAuthController],
  providers: [SystemPostAuthService],
})
export class SystemPostAuthModule {}
