import { int, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { MenuTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysMenu = mysqlTable('sys_menu', {
  ...baseColumns(),
  parentId: varchar('parent_id', { length: 255 }),
  menuName: varchar('menu_name', { length: 255 }).notNull(),
  menuKey: varchar('menu_key', { length: 255 }).notNull(),
  menuType: enumColumn('menu_type', MenuTypeEnumValues).notNull(),
  orderNum: int('order_num').notNull(),
  path: varchar('path', { length: 255 }),
  component: varchar('component', { length: 255 }),
  redirect: varchar('redirect', { length: 255 }),
  icon: varchar('icon', { length: 255 }),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  isCache: enumColumn('is_cache', YesOrNoEnumValues),
  isFrame: enumColumn('is_frame', YesOrNoEnumValues),
  isVisible: enumColumn('is_visible', YesOrNoEnumValues),
  remark: varchar('remark', { length: 255 }),
}, t => [
  uniqueIndex('sys_menu_menu_key_unique').on(t.menuKey),
])

export type SysMenu = typeof sysMenu.$inferSelect
export type NewSysMenu = typeof sysMenu.$inferInsert
