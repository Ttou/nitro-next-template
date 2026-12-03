import type { ClsModuleAsyncOptions } from 'nestjs-cls'
import type { Database } from '~db/database'
import type { IConfig } from '../config.interface'
import { ClsPluginTransactional } from '@nestjs-cls/transactional'
import { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import { ConfigService } from '@nestjs/config'
import { DrizzleModule, getDrizzleToken } from '@nestjs/drizzle'

/**
 * AsyncLocalStorage（CLS）模块的异步注册参数，开发环境挂载请求上下文；
 * 同时注册事务插件，供业务通过 `TransactionHost` / `@Transactional()` 传播 Drizzle 事务
 */
export const clsModuleAsyncOptions: ClsModuleAsyncOptions = {
  global: true,
  plugins: [
    new ClsPluginTransactional({
      imports: [DrizzleModule],
      adapter: new TransactionalAdapterDrizzleOrm<Database>({
        drizzleInstanceToken: getDrizzleToken(),
      }),
    }),
  ],
  useFactory: (configService: ConfigService) => {
    return configService.getOrThrow<IConfig['cls']>('cls')
  },
  inject: [ConfigService],
}
