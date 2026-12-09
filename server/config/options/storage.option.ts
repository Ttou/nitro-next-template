import type { StorageOptionsFactory } from '@nestjs/storage'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * 对象存储配置工厂（默认磁盘与各磁盘定义），从全局配置读取 `storage` 命名空间
 */
@Injectable()
export class StorageModuleOptions implements StorageOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createStorageOptions() {
    return this.configService.getOrThrow<IConfig['storage']>('storage')
  }
}
