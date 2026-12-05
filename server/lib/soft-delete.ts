import type { MySqlColumn } from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'

/** 软删行的键改写标记 */
const DELETED_MARK = '#deleted#'

/** 改写后键的最大长度：varchar(255) 需为标记与 36 位 id 留出余量 */
const MAX_KEY_LENGTH = 200

/**
 * 软删时改写参与唯一索引的键列。
 *
 * 唯一索引含 `is_delete`，软删行会一直占住 `(key, '1')`，同一 key 第二次软删必然冲突。
 * 改写为 `key#deleted#id` 后每行都唯一；配合「只更新未删除行」的条件，重复软删不会再次追加。
 */
export function softDeleteKey(column: MySqlColumn, idColumn: MySqlColumn) {
  return sql`concat(left(${column}, ${MAX_KEY_LENGTH}), ${DELETED_MARK}, ${idColumn})`
}
