import type { Database } from '~db/database'
import { drizzle } from 'drizzle-orm/mysql2'
import { relations } from '~db/relations'
import { getConfig } from './config'
import { logger } from './logger'

const { connection, debug } = getConfig().drizzle

/** h3 侧 Drizzle 单例；Nest 的 DrizzleModule 也复用该实例，避免双栈连接池翻倍 */
export const db: Database = drizzle({
  connection,
  relations,
  logger: debug
    ? {
        logQuery: (query: string) => logger.debug(query),
      }
    : false,
})
