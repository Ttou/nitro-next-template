import { env } from 'node:process'
import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import { relations } from '../db/relations.ts'
import { resolve } from './util.ts'

/**
 * 脚本侧数据库连接：供建库、迁移与种子脚本共用。
 *
 * 默认连接本地开发库；部署环境可通过 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME 覆盖，
 * 迁移脚本据此在生产库上执行。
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
    await client.query(`CREATE DATABASE IF NOT EXISTS \`${connection.database}\` DEFAULT CHARACTER SET utf8mb4`)
  }
  finally {
    await client.end()
  }
}

/** 删除整个数据库，仅用于本地重置结构 */
export async function dropDatabase() {
  const client = await createServerConnection()

  try {
    await client.query(`DROP DATABASE IF EXISTS \`${connection.database}\``)
  }
  finally {
    await client.end()
  }
}

/** 迁移文件目录（drizzle-kit generate 的 out 配置） */
export const migrationsFolder = resolve('db/migrations')
