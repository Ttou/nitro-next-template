import type { ExcelModuleOptionsFactory } from '~nestjs-modules/excel'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * Excel 导入导出模块配置工厂，从全局配置读取 `excel` 命名空间
 */
@Injectable()
export class ExcelModuleOptions implements ExcelModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createExcelOptions() {
    return this.configService.getOrThrow<IConfig['excel']>('excel')
  }
}
