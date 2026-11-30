import { Module } from '@nestjs/common'
import { SystemDeptController } from './dept.controller'
import { SystemDeptService } from './dept.service'

@Module({
  controllers: [SystemDeptController],
  providers: [SystemDeptService],
  exports: [SystemDeptService],
})
export class SystemDeptModule {}
