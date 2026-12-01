import { Module } from '@nestjs/common'
import { SystemDictDataController } from './data.controller'
import { SystemDictDataService } from './data.service'

/**
 * 字典数据模块：注册字典数据控制器与服务，并导出服务供其他模块读取字典项
 */
@Module({
  controllers: [SystemDictDataController],
  providers: [SystemDictDataService],
  exports: [SystemDictDataService],
})
export class SystemDictDataModule {}
