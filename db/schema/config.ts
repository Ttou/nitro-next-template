import { mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysConfig = mysqlTable('sys_config', {
  ...baseColumns(),
  configKey: varchar('config_key', { length: 255 }).notNull(),
  configName: varchar('config_name', { length: 255 }).notNull(),
  configValue: varchar('config_value', { length: 255 }).notNull(),
  isBuiltin: enumColumn('is_builtin', YesOrNoEnumValues).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_config_config_key_is_delete_unique').on(t.configKey, t.isDelete),
])

export type SysConfig = typeof sysConfig.$inferSelect
export type NewSysConfig = typeof sysConfig.$inferInsert
