import { datetime, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysUser = mysqlTable('sys_user', {
  ...baseColumns(),
  userName: varchar('user_name', { length: 255 }).notNull(),
  nickName: varchar('nick_name', { length: 255 }).notNull(),
  password: varchar('password', { length: 255 }).notNull(),
  passwordUpdatedAt: datetime('password_updated_at', { mode: 'date' }),
  email: varchar('email', { length: 255 }),
  phone: varchar('phone', { length: 255 }),
  sex: varchar('sex', { length: 255 }),
  avatar: varchar('avatar', { length: 255 }),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isEmailVerified: enumColumn('is_email_verified', YesOrNoEnumValues).notNull().default(YesOrNoEnum.YES),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull(),
  remark: varchar('remark', { length: 255 }),
}, t => [
  // 带上 is_delete：软删后同名账号才能重建，否则唯一索引会把已删记录一直占住
  uniqueIndex('sys_user_user_name_is_delete_unique').on(t.userName, t.isDelete),
  uniqueIndex('sys_user_email_is_delete_unique').on(t.email, t.isDelete),
])

export type SysUser = typeof sysUser.$inferSelect
export type NewSysUser = typeof sysUser.$inferInsert
