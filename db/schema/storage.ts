import { index, int, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { StorageBizEnumValues, StorageVisibilityEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysStorageFile = mysqlTable('sys_storage_file', {
  ...baseColumns(),
  key: varchar('key', { length: 255 }).notNull(),
  visibility: enumColumn('visibility', StorageVisibilityEnumValues).notNull(),
  biz: enumColumn('biz', StorageBizEnumValues).notNull(),
  originalName: varchar('original_name', { length: 255 }).notNull(),
  contentType: varchar('content_type', { length: 255 }).notNull(),
  size: int('size').notNull(),
  ownerId: varchar('owner_id', { length: 255 }).notNull(),
  hash: varchar('hash', { length: 64 }),
}, t => [
  uniqueIndex('sys_storage_file_key_unique').on(t.key),
  index('sys_storage_file_owner_id_index').on(t.ownerId),
  index('sys_storage_file_hash_index').on(t.hash),
])

export type SysStorageFile = typeof sysStorageFile.$inferSelect
export type NewSysStorageFile = typeof sysStorageFile.$inferInsert
