import type { AppConfigService } from './config'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { Component } from '~server/container/component'
import { logger } from '~server/lib/logger'

type DrizzleDb = ReturnType<typeof drizzle<typeof relations>>

/** Drizzle 单例：请求、队列消费者与脚本共用同一连接池 */
export class Database extends Component<{ config: AppConfigService }> {
  static override readonly key = 'db'
  static override readonly order = 10

  #client!: DrizzleDb

  override async asyncInit(signal?: AbortSignal): Promise<void> {
    const { connection, debug } = this.deps.config.value.drizzle

    const client = drizzle({
      connection,
      relations,
      logger: debug
        ? {
            logQuery: (query: string) => logger.debug(query),
          }
        : false,
    })

    // 初始化超时被中止时关闭连接池，避免回滚释放之后又建起新的连接
    signal?.addEventListener('abort', () => {
      void client.$client.end()
    }, { once: true })

    this.#client = client
  }

  get client(): DrizzleDb {
    return this.#client
  }

  override async probe(): Promise<unknown> {
    return this.#client.execute(sql`select 1`)
  }

  override async dispose(): Promise<void> {
    // 初始化未完成（回滚场景）时没有连接池可关
    await this.#client?.$client.end()
  }
}
