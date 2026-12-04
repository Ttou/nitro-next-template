import type { DrizzleModuleFactoryOptions, DrizzleOptionsFactory } from '@nestjs/drizzle'
import { Injectable } from '@nestjs/common'
import { db } from '~server/compat/db'

/**
 * 直接复用 h3 侧创建的 Drizzle 单例：双栈期间共享同一个连接池与配置来源。
 */
@Injectable()
export class DrizzleModuleOptions implements DrizzleOptionsFactory {
  createDrizzleOptions(): DrizzleModuleFactoryOptions {
    return {
      db,
    }
  }
}
