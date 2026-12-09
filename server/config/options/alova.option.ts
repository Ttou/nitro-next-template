import type { AlovaModuleOptionsFactory } from '~nestjs-modules/alova'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * Alova 模块配置工厂，从全局配置读取 `alova` 命名空间
 */
@Injectable()
export class AlovaModuleOptions implements AlovaModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createAlovaOptions() {
    return this.configService.getOrThrow<IConfig['alova']>('alova')
  }
}
