import type { Database } from '../db/database.ts'
import { exit } from 'node:process'
import { count } from 'drizzle-orm'
import { sysUser } from '../db/schema/index.ts'
import { seedDatabase } from '../db/seeders/index.ts'
import { getDb } from './db-util.ts'

/**
 * 写入种子数据：执行 seedDatabase，需先跑 db:init 建好表结构。
 *
 * 种子脚本是「空库初始化」而不是增量补丁：库里已有账号时直接拒绝，
 * 否则各 Seeder 会中途撞唯一索引，留下写了一半的数据。要重建请先 `pnpm db:init --force`。
 */
async function run() {
  const db = getDb()
  let failed = false

  try {
    const [row] = await db.select({
      value: count(),
    }).from(sysUser)

    if ((row?.value ?? 0) > 0) {
      console.error('数据库已有用户数据，种子脚本只用于空库初始化。')
      console.error('需要重建请执行：pnpm db:init --force && pnpm db:seed')
      failed = true
      return
    }

    // 全部 Seeder 放进一个事务：中途失败整体回滚，不会留下半截数据
    const { initPassword } = await db.transaction(async tx => seedDatabase(tx as unknown as Database))

    console.log('初始化数据库数据成功')
    console.log(`管理员账号：admin    初始密码：${initPassword}`)
    console.log('初始密码固定为 123456，请登录后立即修改')
  }
  finally {
    await db.$client.end()
  }

  exit(failed ? 1 : 0)
}
run()
