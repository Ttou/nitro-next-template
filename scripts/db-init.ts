import { exit } from 'node:process'
import { getOrm } from './db-util.ts'

/**
 * 重置数据库结构：删库后按迁移文件重建全部表，用于本地开发重置。
 *
 * 不再用实体直接对比建表，保证开发库结构与迁移文件一致；数据需再执行 `pnpm db:seed` 写入。
 */
async function run() {
  const orm = await getOrm()

  try {
    await orm.schema.drop({ dropDb: true })
    // 删库后重新创建空库，迁移才能在干净的数据库上执行
    await orm.schema.ensureDatabase()

    const applied = await orm.migrator.up()
    console.log(`已执行 ${applied.length} 个迁移`)
  }
  finally {
    await orm.close(true)
  }

  console.log('初始化数据库结构成功')
  exit(0)
}
run()
