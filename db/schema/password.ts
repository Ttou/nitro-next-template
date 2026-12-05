import { foreignKey, index, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { baseColumns } from './base.ts'
import { sysUser } from './user.ts'

export const sysPasswordHistory = mysqlTable('sys_password_history', {
  ...baseColumns(),
  userId: varchar('user_id', { length: 36 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
}, t => [
  index('sys_password_history_user_id_created_at_index').on(t.userId, t.createdAt),
  foreignKey({
    name: 'sys_password_history_user_id_foreign',
    columns: [t.userId],
    foreignColumns: [sysUser.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

export type SysPasswordHistory = typeof sysPasswordHistory.$inferSelect
export type NewSysPasswordHistory = typeof sysPasswordHistory.$inferInsert
