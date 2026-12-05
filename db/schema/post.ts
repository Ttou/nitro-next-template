import { mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysPost = mysqlTable('sys_post', {
  ...baseColumns(),
  postKey: varchar('post_key', { length: 255 }).notNull(),
  postName: varchar('post_name', { length: 255 }).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_post_post_key_is_delete_unique').on(t.postKey, t.isDelete),
])

export type SysPost = typeof sysPost.$inferSelect
export type NewSysPost = typeof sysPost.$inferInsert
