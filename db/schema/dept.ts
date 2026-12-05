import type { AnyMySqlColumn } from 'drizzle-orm/mysql-core'
import { mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysDept = mysqlTable('sys_dept', {
  ...baseColumns(),
  // 自引用必须用惰性列引用，否则类型推断会在自身初始化器里绕成环
  parentId: varchar('parent_id', { length: 36 }).references((): AnyMySqlColumn => sysDept.id, {
    onUpdate: 'cascade',
    onDelete: 'restrict',
  }),
  deptKey: varchar('dept_key', { length: 255 }).notNull(),
  deptName: varchar('dept_name', { length: 255 }).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_dept_dept_key_is_delete_unique').on(t.deptKey, t.isDelete),
])

export type SysDept = typeof sysDept.$inferSelect
export type NewSysDept = typeof sysDept.$inferInsert
