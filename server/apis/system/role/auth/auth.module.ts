import { Module } from '@nestjs/common'
import { SystemRoleAuthController } from './auth.controller'
import { SystemRoleAuthService } from './auth.service'

/**
 * 系统角色权限模块：注册角色-用户分配接口与服务
 */
@Module({
  controllers: [SystemRoleAuthController],
  providers: [SystemRoleAuthService],
})
export class SystemRoleAuthModule {}
