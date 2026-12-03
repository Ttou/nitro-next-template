import type { DrizzleModuleFactoryOptions, DrizzleOptionsFactory } from '@nestjs/drizzle'
import type { IConfig } from '../config.interface'
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'

/**
 * Drizzle 配置工厂：从全局配置读取连接参数，开发环境把 SQL 打到 Nest 日志
 */
@Injectable()
export class DrizzleModuleOptions implements DrizzleOptionsFactory {
  private readonly logger = new Logger('Drizzle')

  constructor(private readonly configService: ConfigService) {}

  createDrizzleOptions(): DrizzleModuleFactoryOptions {
    const { connection, debug } = this.configService.getOrThrow<IConfig['drizzle']>('drizzle')

    return {
      drizzle,
      connection,
      relations,
      logger: debug
        ? {
            logQuery: (query: string) => this.logger.log(query),
          }
        : undefined,
    }
  }
}
