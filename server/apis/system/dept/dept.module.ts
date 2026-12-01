import { Module } from '@nestjs/common'
import { SystemDeptController } from './dept.controller'
import { SystemDeptService } from './dept.service'

/**
 * 系统部门模块：注册部门控制器与服务，并导出服务供用户/角色等模块复用
 */
@Module({
  controllers: [SystemDeptController],
  providers: [SystemDeptService],
  exports: [SystemDeptService],
})
export class SystemDeptModule {}
