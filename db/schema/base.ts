import { datetime, mysqlEnum, varchar } from 'drizzle-orm/mysql-core'
import { generateId } from '../../shared/utils/index.ts'

/** 主键与审计字段，对应原 BaseEntity；每次调用返回全新列定义 */
export function baseColumns() {
  return {
    id: varchar('id', { length: 36 }).primaryKey().$defaultFn(() => generateId()),
    createBy: varchar('create_by', { length: 255 }),
    createdAt: datetime('created_at', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
    updateBy: varchar('update_by', { length: 255 }),
    updatedAt: datetime('updated_at', { mode: 'date' })
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdate(() => new Date()),
  }
}

/** enum-plus 的 values 是普通数组，drizzle 需要非空元组类型 */
export function enumColumn<T extends readonly string[]>(name: string, values: T) {
  return mysqlEnum(name, values as unknown as [T[number], ...T[number][]])
}

/** 公共审计字段的值类型（不含表结构） */
export interface BaseEntity {
  id: string
  createBy: string | null
  createdAt: Date
  updateBy: string | null
  updatedAt: Date
}
