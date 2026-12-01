import type { RedisModuleOptionsFactory } from '@nestjs-modules/ioredis'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

/**
 * Redis 连接配置工厂，从全局配置读取 `redis` 命名空间
 */
@Injectable()
export class RedisModuleOptions implements RedisModuleOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createRedisModuleOptions() {
    return this.configService.getOrThrow<IConfig['redis']>('redis')
  }
}
