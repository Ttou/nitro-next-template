import { Module } from '@nestjs/common'
import { SystemMenuController } from './menu.controller'
import { SystemMenuService } from './menu.service'

/**
 * 系统菜单模块：注册菜单控制器与服务
 */
@Module({
  controllers: [SystemMenuController],
  providers: [SystemMenuService],
})
export class SystemMenuModule {}
