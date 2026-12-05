import type { InfraProvider } from '~server/lib/provider-registry'
import type { AppConfig } from './config'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { logger } from '~server/lib/logger'
import { resolveInfra } from '~server/lib/provider-registry'

function createDb(config: AppConfig) {
  const { connection, debug } = config.drizzle

  return drizzle({
    connection,
    relations,
    logger: debug
      ? {
          logQuery: (query: string) => logger.debug(query),
        }
      : false,
  })
}

/** Drizzle 单例：请求、队列消费者与脚本共用同一连接池 */
export const databaseProvider: InfraProvider<ReturnType<typeof createDb>, { config: AppConfig }> = {
  key: 'db',
  name: 'MySQL',
  order: 10,
  create: ({ config }) => createDb(config),
  probe: db => db.execute(sql`select 1`),
  dispose: async db => db.$client.end(),
}

export function getDb(): ReturnType<typeof createDb> {
  return resolveInfra(databaseProvider)
}
