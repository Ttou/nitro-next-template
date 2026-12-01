import { exit } from 'node:process'
import { DatabaseSeeders } from '../db/seeders/index.ts'
import { getOrm } from './db-util.ts'

/**
 * 写入种子数据：执行 DatabaseSeeders，需先跑 db-init 建好表结构。
 */
async function run() {
  const orm = await getOrm()

  await orm.seeder.seed(DatabaseSeeders)
  await orm.close(true)

  console.log('初始化数据库数据成功')
  exit(0)
}
run()
