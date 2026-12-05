import type { AppConfigService } from './config'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { resolve } from '~server/container'
import { logger } from '~server/lib/logger'

type DrizzleDb = ReturnType<typeof drizzle<typeof relations>>

/** Drizzle 单例：请求、队列消费者与脚本共用同一连接池 */
export class Database {
  static readonly key = 'db'
  static readonly order = 10

  #client!: DrizzleDb

  constructor(private readonly deps: { config: AppConfigService }) {}

  async asyncInit(): Promise<void> {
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

  async probe(): Promise<unknown> {
    return this.#client.execute(sql`select 1`)
  }

  async dispose(): Promise<void> {
    await this.#client.$client.end()
  }
}

/** @deprecated 使用 `resolve(Database).client` */
export function getDb(): DrizzleDb {
  return resolve(Database).client
}
