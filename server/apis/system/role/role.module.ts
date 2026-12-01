import { Module } from '@nestjs/common'
import { SystemRoleController } from './role.controller'
import { SystemRoleService } from './role.service'

/**
 * 系统角色模块：注册角色控制器与服务，并导出服务供用户等模块复用
 */
@Module({
  controllers: [SystemRoleController],
  providers: [SystemRoleService],
  exports: [SystemRoleService],
})
export class SystemRoleModule {}
