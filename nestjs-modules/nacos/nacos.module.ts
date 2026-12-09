import type { DynamicModule } from '@nestjs/common'
import type { NacosModuleOptions } from './nacos.interface'
import { Module } from '@nestjs/common'
import { NacosConfigService } from './nacos.config.service'
import { NACOS_OPTIONS } from './nacos.constant'

/**
 * Nacos 配置中心模块（仅配置，不包含服务注册发现）。
 *
 * 参照 cl-nestjs-nacos 的 forRoot 模式：连接参数在注册时传入，
 * 配置由 `NacosConfigService` 一次性加载后供全局注入。
 */
@Module({})
export class NacosModule {
  static forRoot(options: NacosModuleOptions, global = true): DynamicModule {
    return {
      global,
      module: NacosModule,
      providers: [
        {
          provide: NACOS_OPTIONS,
          useValue: options,
        },
        NacosConfigService,
      ],
      exports: [NacosConfigService],
    }
  }
}
