import { index, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { baseColumns } from './base.ts'

export const sysPasswordHistory = mysqlTable('sys_password_history', {
  ...baseColumns(),
  userId: varchar('user_id', { length: 255 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
}, t => [
  index('sys_password_history_user_id_created_at_index').on(t.userId, t.createdAt),
])

export type SysPasswordHistory = typeof sysPasswordHistory.$inferSelect
export type NewSysPasswordHistory = typeof sysPasswordHistory.$inferInsert
