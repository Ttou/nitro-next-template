import { Module } from '@nestjs/common'
import { SystemUserController } from './user.controller'
import { SystemUserService } from './user.service'

/**
 * 系统用户模块：注册用户控制器与服务，并导出服务供其他模块复用
 */
@Module({
  controllers: [SystemUserController],
  providers: [SystemUserService],
  exports: [SystemUserService],
})
export class SystemUserModule {}
