import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { relations } from './relations.ts'

export type Database = MySql2Database<typeof relations>
