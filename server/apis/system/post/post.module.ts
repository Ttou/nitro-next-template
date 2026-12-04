import { Module } from '@nestjs/common'
import { SystemPostService } from './post.service'

/**
 * 系统岗位模块：仅保留服务，供导入任务 SSE 消费端按行落库
 */
@Module({
  providers: [SystemPostService],
  exports: [SystemPostService],
})
export class SystemPostModule {}
