import type { CacheModuleOptionsFactory } from '~nestjs-modules/cache'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * 缓存模块配置工厂（键前缀、默认过期时间），从全局配置读取 `cache` 命名空间
 */
@Injectable()
export class CacheModuleOptions implements CacheModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createCacheOptions() {
    return this.configService.getOrThrow<IConfig['cache']>('cache')
  }
}
