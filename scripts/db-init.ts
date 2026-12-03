import { exit } from 'node:process'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { dropDatabase, ensureDatabase, getDb, migrationsFolder } from './db-util.ts'

/**
 * 重置数据库结构：删库后按迁移文件重建全部表，用于本地开发重置。
 *
 * 数据需再执行 `pnpm db:seed` 写入。
 */
async function run() {
  await dropDatabase()
  await ensureDatabase()

  const db = getDb()

  try {
    await migrate(db, { migrationsFolder })
  }
  finally {
    await db.$client.end()
  }

  console.log('初始化数据库结构成功')
  exit(0)
}

run()
