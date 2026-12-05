import { env } from 'node:process'
import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import { relations } from '../db/relations.ts'
import { resolve } from './util.ts'

/**
 * 脚本侧数据库连接：供建库、迁移与种子脚本共用。
 *
 * 这里默认用管理员账号（需要 DDL 权限），与运行期的最小权限应用账号分开：
 * 运行期账号见 `.config.*.yaml` 的 `drizzle.connection`（可用 DB_USER / DB_PASSWORD 覆盖）。
 * 部署环境可通过 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME 覆盖。
 */
const connection = {
  host: env.DB_HOST || '127.0.0.1',
  port: Number(env.DB_PORT) || 3306,
  user: env.DB_USER || 'root',
  password: env.DB_PASSWORD ?? 'root',
  database: env.DB_NAME || 'nitro_template',
}

/** 不指定库名的连接，用于建库 / 删库等跨库操作 */
function createServerConnection() {
  const { database: _database, ...server } = connection

  return mysql.createConnection(server)
}

/** 脚本用 drizzle 实例，关系定义与运行期保持一致 */
export function getDb() {
  return drizzle({ connection, relations, logger: true })
}

/** 目标库不存在时按连接参数创建，保证新环境可以直接跑迁移 */
export async function ensureDatabase() {
  const client = await createServerConnection()

  try {
    // 库名来自环境变量，必须转义；排序规则与 docker-compose 的 MySQL 保持一致
    await client.query(`CREATE DATABASE IF NOT EXISTS ${mysql.escapeId(connection.database)} DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
  }
  finally {
    await client.end()
  }
}

/** 删除整个数据库，仅用于本地重置结构 */
export async function dropDatabase() {
  const client = await createServerConnection()

  try {
    await client.query(`DROP DATABASE IF EXISTS ${mysql.escapeId(connection.database)}`)
  }
  finally {
    await client.end()
  }
}

/** 迁移文件目录（drizzle-kit generate 的 out 配置） */
export const migrationsFolder = resolve('db/migrations')
