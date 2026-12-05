import { mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysDictType = mysqlTable('sys_dict_type', {
  ...baseColumns(),
  dictName: varchar('dict_name', { length: 255 }).notNull(),
  dictType: varchar('dict_type', { length: 255 }).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_dict_type_dict_type_is_delete_unique').on(t.dictType, t.isDelete),
])

export const sysDictData = mysqlTable('sys_dict_data', {
  ...baseColumns(),
  dictLabel: varchar('dict_label', { length: 255 }).notNull(),
  dictValue: varchar('dict_value', { length: 255 }).notNull(),
  dictType: varchar('dict_type', { length: 255 }).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_dict_data_dict_type_dict_value_is_delete_unique').on(t.dictType, t.dictValue, t.isDelete),
])

export type SysDictType = typeof sysDictType.$inferSelect
export type NewSysDictType = typeof sysDictType.$inferInsert
export type SysDictData = typeof sysDictData.$inferSelect
export type NewSysDictData = typeof sysDictData.$inferInsert
