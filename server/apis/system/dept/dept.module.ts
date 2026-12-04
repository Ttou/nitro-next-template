import { Module } from '@nestjs/common'
import { SystemDeptService } from './dept.service'

/**
 * 系统部门模块：注册部门服务（供导入任务消费），接口已迁移至 h3
 */
@Module({
  providers: [SystemDeptService],
  exports: [SystemDeptService],
})
export class SystemDeptModule {}
