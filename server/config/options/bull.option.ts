import type { SharedBullConfigurationFactory } from '@nestjs/bullmq'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * BullMQ 共享配置工厂（连接、队列前缀），从全局配置读取 `bull` 命名空间
 */
@Injectable()
export class BullModuleOptions implements SharedBullConfigurationFactory {
  constructor(private readonly configService: ConfigService) {}

  createSharedConfiguration() {
    return this.configService.getOrThrow<IConfig['bull']>('bull')
  }
}
