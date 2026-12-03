import { mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysDept = mysqlTable('sys_dept', {
  ...baseColumns(),
  parentId: varchar('parent_id', { length: 255 }),
  deptKey: varchar('dept_key', { length: 255 }).notNull(),
  deptName: varchar('dept_name', { length: 255 }).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_dept_dept_key_unique').on(t.deptKey),
])

export type SysDept = typeof sysDept.$inferSelect
export type NewSysDept = typeof sysDept.$inferInsert
