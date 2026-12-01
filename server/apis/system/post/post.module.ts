import { Module } from '@nestjs/common'
import { SystemPostController } from './post.controller'
import { SystemPostService } from './post.service'

/**
 * 系统岗位模块：注册岗位控制器与服务，并导出服务供用户等模块复用
 */
@Module({
  controllers: [SystemPostController],
  providers: [SystemPostService],
  exports: [SystemPostService],
})
export class SystemPostModule {}
