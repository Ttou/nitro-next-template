import type { Database } from '~db/database'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { getConfig } from './config'
import { logger } from './logger'

const { connection, debug } = getConfig().drizzle

/** Drizzle 单例：请求、队列消费者与脚本共用同一连接池 */
export const db: Database = drizzle({
  connection,
  relations,
  logger: debug
    ? {
        logQuery: (query: string) => logger.debug(query),
      }
    : false,
})
