import { mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { DataScopeEnum, DataScopeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysRole = mysqlTable('sys_role', {
  ...baseColumns(),
  roleKey: varchar('role_key', { length: 255 }).notNull(),
  roleName: varchar('role_name', { length: 255 }).notNull(),
  dataScope: enumColumn('data_scope', DataScopeEnumValues).notNull().default(DataScopeEnum.ALL),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_role_role_key_is_delete_unique').on(t.roleKey, t.isDelete),
])

export type SysRole = typeof sysRole.$inferSelect
export type NewSysRole = typeof sysRole.$inferInsert
