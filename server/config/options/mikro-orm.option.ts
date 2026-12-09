import type { MikroOrmOptionsFactory } from '@mikro-orm/nestjs'
import type { IConfig } from '../config.interface'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '../config.service'

/**
 * MikroORM 配置工厂（数据库连接、实体注册），从全局配置读取 `mikro-orm` 命名空间
 */
@Injectable()
export class MikroOrmModuleOptions implements MikroOrmOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createMikroOrmOptions(_contextName?: string) {
    return this.configService.getOrThrow<IConfig['mikro-orm']>('mikro-orm')
  }
}
