import type { AlovaModuleOptions } from './alova.interface'
import { Module } from '@nestjs/common'
import { createAlova } from 'alova'
import { ALOVA_INSTANCE, defaultOptions } from './alova.constant'
import { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } from './alova.module-define'

/**
 * alova 模块：将 createAlova 实例注册为单例并导出，
 * 通过 forRoot / forRootAsync 传入的配置会覆盖 defaultOptions 中的默认项
 */
@Module({
  providers: [
    {
      provide: ALOVA_INSTANCE,
      useFactory: (options: AlovaModuleOptions) => createAlova(Object.assign({}, defaultOptions, options)),
      inject: [MODULE_OPTIONS_TOKEN],
    },
  ],
  exports: [ALOVA_INSTANCE],
})
export class AlovaModule extends ConfigurableModuleClass {}
