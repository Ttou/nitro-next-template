import { Module } from '@nestjs/common'
import { SystemUserController } from './user.controller'
import { SystemUserService } from './user.service'

@Module({
  controllers: [SystemUserController],
  providers: [SystemUserService],
  exports: [SystemUserService],
})
export class SystemUserModule {}
