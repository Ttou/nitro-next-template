import type { ClsModuleAsyncOptions } from 'nestjs-cls'
import type { IConfig } from '../config.interface'
import { ConfigService } from '@nestjs/config'

/**
 * AsyncLocalStorage（CLS）模块的异步注册参数，开发环境挂载请求上下文并生成请求 ID
 */
export const clsModuleAsyncOptions: ClsModuleAsyncOptions = {
  global: true,
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['cls']>('cls')
  },
  inject: [ConfigService],
}
