import { Module } from '@nestjs/common'
import { SystemDictTypeController } from './type.controller'
import { SystemDictTypeService } from './type.service'

/**
 * 字典类型模块：注册字典类型控制器与服务，并导出服务供其他模块使用
 */
@Module({
  controllers: [SystemDictTypeController],
  providers: [SystemDictTypeService],
  exports: [SystemDictTypeService],
})
export class SystemDictTypeModule {}
