import { Module } from '@nestjs/common'
import { ConfigurableModuleClass } from './excel.module-define'
import { ExcelService } from './excel.service'

/**
 * 表格模块：提供 ExcelService，
 * 通过 forRoot / forRootAsync 传入默认工作表名与文件名等配置
 */
@Module({
  providers: [ExcelService],
  exports: [ExcelService],
})
export class ExcelModule extends ConfigurableModuleClass {}
