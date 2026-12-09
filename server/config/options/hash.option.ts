import type { HashModuleOptionsFactory } from '~nestjs-modules/hash'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * 哈希模块配置工厂（bcrypt 盐与成本因子），从全局配置读取 `hash` 命名空间
 */
@Injectable()
export class HashModuleOptions implements HashModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createHashOptions() {
    return this.configService.getOrThrow<IConfig['hash']>('hash')
  }
}
