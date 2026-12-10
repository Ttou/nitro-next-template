import type { IConfig } from './config.interface'
import { Global, Module } from '@nestjs/common'
import { Subject } from 'rxjs'
import { NacosConfigService, NacosModule, resolveNacosConfigOptions } from '~nestjs-modules/nacos'
import { APP_ENV } from '~server/constants'
import { ConfigReloader } from './config-reloader'
import { CONFIG, CONFIG_CHANGES } from './config.constant'
import { ConfigService } from './config.service'
import { createConfiguration } from './configuration'
import { assertRuntimeConfig } from './runtime-config'

/**
 * 应用配置模块：先从 Nacos 加载运行时配置，再计算各模块所需的完整配置。
 *
 * 全局导出 `CONFIG` 与 `ConfigService`，其他模块的异步工厂注入
 * `ConfigService` 即可，Nest 会等待 Nacos 加载完成后再实例化它们。
 */
@Global()
@Module({
  imports: [
    NacosModule.forRoot(resolveNacosConfigOptions(APP_ENV)),
  ],
  providers: [
    {
      provide: CONFIG,
      useFactory: async (nacos: NacosConfigService): Promise<IConfig> => {
        const runtime = assertRuntimeConfig(await nacos.load())
        return createConfiguration(runtime)
      },
      inject: [NacosConfigService],
    },
    {
      provide: CONFIG_CHANGES,
      useFactory: () => new Subject<IConfig>(),
    },
    ConfigService,
    ConfigReloader,
  ],
  exports: [CONFIG, CONFIG_CHANGES, ConfigService],
})
export class ConfigModule {}
