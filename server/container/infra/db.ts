import type { AppConfigService } from './config'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { resolve } from '~server/container'
import { Component } from '~server/container/component'
import { logger } from '~server/lib/logger'

type DrizzleDb = ReturnType<typeof drizzle<typeof relations>>

/** Drizzle 单例：请求、队列消费者与脚本共用同一连接池 */
export class Database extends Component<{ config: AppConfigService }> {
  static override readonly key = 'db'
  static override readonly order = 10

  #client!: DrizzleDb

  override async asyncInit(): Promise<void> {
    const { connection, debug } = this.deps.config.value.drizzle

    this.#client = drizzle({
      connection,
      relations,
      logger: debug
        ? {
            logQuery: (query: string) => logger.debug(query),
          }
        : false,
    })
  }

  get client(): DrizzleDb {
    return this.#client
  }

  override async probe(): Promise<unknown> {
    return this.#client.execute(sql`select 1`)
  }

  override async dispose(): Promise<void> {
    await this.#client.$client.end()
  }
}

/** @deprecated 使用 `resolve(Database).client` */
export function getDb(): DrizzleDb {
  return resolve(Database).client
}
