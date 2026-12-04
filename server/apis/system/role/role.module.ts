import { Module } from '@nestjs/common'
import { SystemRoleService } from './role.service'

/**
 * 系统角色模块：仅保留服务，供导入任务 SSE 消费端按行落库
 */
@Module({
  providers: [SystemRoleService],
  exports: [SystemRoleService],
})
export class SystemRoleModule {}
