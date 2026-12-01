import type { ExcelModuleOptions } from './excel.interface'
import { ConfigurableModuleBuilder } from '@nestjs/common'

/**
 * 通过 ConfigurableModuleBuilder 为表格模块生成 forRoot / forRootAsync 能力。
 */

export interface ExcelModuleExtras {
  /** 是否注册为全局模块，默认 false */
  isGlobal?: boolean
}

/** ConfigurableModuleClass 提供动态模块方法，MODULE_OPTIONS_TOKEN 用于注入解析后的配置 */
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN }
  = new ConfigurableModuleBuilder<ExcelModuleOptions>()
    .setFactoryMethodName('createExcelOptions')
    .setExtras<ExcelModuleExtras>(
      {
        isGlobal: false,
      },
      (definition, extras) => ({
        ...definition,
        global: extras.isGlobal,
      }),
    )
    .build()
