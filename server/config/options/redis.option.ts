import type { RedisModuleOptionsFactory } from '~nestjs-modules/redis'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * Redis 连接配置工厂，从全局配置读取 `redis` 命名空间
 */
@Injectable()
export class RedisModuleOptions implements RedisModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createRedisOptions() {
    return this.configService.getOrThrow<IConfig['redis']>('redis')
  }
}
