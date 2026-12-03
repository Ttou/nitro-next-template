import { exit } from 'node:process'
import { seedDatabase } from '../db/seeders/index.ts'
import { getDb } from './db-util.ts'

/**
 * 写入种子数据：执行 seedDatabase，需先跑 db:init 建好表结构。
 */
async function run() {
  const db = getDb()

  try {
    await seedDatabase(db)
  }
  finally {
    await db.$client.end()
  }

  console.log('初始化数据库数据成功')
  exit(0)
}
run()
