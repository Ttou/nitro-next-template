import { Module } from '@nestjs/common'
import { SystemUserService } from './user.service'

/**
 * 系统用户模块：仅保留服务，供导入任务 SSE 消费使用
 */
@Module({
  providers: [SystemUserService],
  exports: [SystemUserService],
})
export class SystemUserModule {}
