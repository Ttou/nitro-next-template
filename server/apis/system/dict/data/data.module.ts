import { Module } from '@nestjs/common'
import { SystemDictDataService } from './data.service'

/**
 * 字典数据模块：仅保留服务，供导入任务 SSE 消费端按行落库
 */
@Module({
  providers: [SystemDictDataService],
  exports: [SystemDictDataService],
})
export class SystemDictDataModule {}
