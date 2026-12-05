import type { AppConfigService } from './app-config'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { Component } from '~server/container/component'

type IDrizzleDb = ReturnType<typeof drizzle<typeof relations>>

/** Drizzle 单例：请求、队列消费者与脚本共用同一连接池 */
export class Database extends Component<{ config: AppConfigService }> {
  static override readonly key = 'db'
  static override readonly order = 10

  #client!: IDrizzleDb

  override async asyncInit(signal?: AbortSignal): Promise<void> {
    const { connection, debug } = this.deps.config.value.drizzle

    const client = drizzle({
      connection,
      relations,
      logger: debug
        ? {
            logQuery: (query: string) => this.logger.debug(query),
          }
        : false,
    })

    // 初始化超时被中止时关闭连接池，避免回滚释放之后又建起新的连接
    signal?.addEventListener('abort', () => {
      void client.$client.end()
    }, { once: true })

    this.#client = client

    // 启动自检：连不上库直接让初始化失败，由容器回滚，而不是带病启动
    await client.execute(sql`select 1`)
  }

  get client(): IDrizzleDb {
    return this.#client
  }

  override async dispose(): Promise<void> {
    // 初始化未完成（回滚场景）时没有连接池可关
    await this.#client?.$client.end()
  }
}
