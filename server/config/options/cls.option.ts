import type { ClsModuleAsyncOptions } from 'nestjs-cls'
import type { IConfig } from '../config.interface'
import { ClsPluginTransactional } from '@nestjs-cls/transactional'
import { TransactionalAdapterMikroOrm } from '~server/customs'
import { ConfigService } from '../config.service'

/**
 * AsyncLocalStorage（CLS）模块的异步注册参数，开发环境挂载请求上下文并生成请求 ID；
 * 同时注册事务插件，供业务通过 `TransactionHost` / `@Transactional()` 控制 MikroORM 事务边界
 */
export const clsModuleAsyncOptions: ClsModuleAsyncOptions = {
  global: true,
  plugins: [
    new ClsPluginTransactional({
      adapter: new TransactionalAdapterMikroOrm(),
    }),
  ],
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['cls']>('cls')
  },
  inject: [ConfigService],
}
