import { argv, env, exit } from 'node:process'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { dropDatabase, ensureDatabase, getDb, migrationsFolder } from './db-util.ts'

/**
 * 重置数据库结构：删库后按迁移文件重建全部表，用于本地开发重置。
 *
 * 删库不可逆，因此设两道闸：`NODE_ENV=production` 一律拒绝，其余环境必须显式传 `--force`。
 * 增量变更请用 `pnpm db:migrate`，它只应用未执行的迁移，不删数据。
 */
async function run() {
  if (env.NODE_ENV === 'production') {
    console.error('拒绝执行：NODE_ENV=production 时不允许删库重建，请改用 pnpm db:migrate')
    exit(1)
  }

  if (!argv.includes('--force')) {
    console.error(`db:init 会先删除整个数据库 ${env.DB_NAME || 'nitro_template'}。`)
    console.error('确认无误后请执行：pnpm db:init --force')
    exit(1)
  }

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
