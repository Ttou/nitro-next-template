import { Module } from '@nestjs/common'
import { SystemDictTypeService } from './type.service'

/**
 * 字典类型模块：仅保留服务，供导入任务 SSE 消费端按行落库
 */
@Module({
  providers: [SystemDictTypeService],
  exports: [SystemDictTypeService],
})
export class SystemDictTypeModule {}
