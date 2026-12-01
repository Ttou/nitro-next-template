import { Module } from '@nestjs/common'
import { SystemRoleMenuController } from './menu.controller'
import { SystemRoleMenuService } from './menu.service'

/**
 * 系统角色菜单模块：注册角色-菜单分配接口与服务
 */
@Module({
  controllers: [SystemRoleMenuController],
  providers: [SystemRoleMenuService],
})
export class SystemRoleMenuModule {}
