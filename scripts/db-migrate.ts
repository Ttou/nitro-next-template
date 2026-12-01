import type { MikroORM } from '@mikro-orm/core'
import { argv, exit } from 'node:process'
import { getOrm } from './db-util.ts'

/**
 * 数据库迁移脚本：按子命令执行迁移或查看状态。
 *
 * 用法：
 * - `pnpm db:migrate`        应用全部待执行迁移（默认）
 * - `pnpm db:migrate down`   回滚最近一批迁移
 * - `pnpm db:migrate status` 查看已执行 / 待执行迁移
 * - `pnpm db:migrate create` 根据实体变更生成新的迁移文件
 */

/** 支持的子命令 */
const COMMANDS = ['up', 'down', 'status', 'create'] as const
type Command = typeof COMMANDS[number]

/** 打印当前迁移状态 */
async function printStatus(orm: MikroORM) {
  const executed = await orm.migrator.getExecuted()
  const pending = await orm.migrator.getPending()

  console.log(`已执行 ${executed.length} 个迁移`)
  for (const row of executed) {
    console.log(`  ✓ ${row.name}`)
  }

  if (pending.length === 0) {
    console.log('没有待执行的迁移')
    return
  }

  console.log(`待执行 ${pending.length} 个迁移`)
  for (const info of pending) {
    console.log(`  - ${info.name}`)
  }
}

async function run() {
  const command = (argv[2] ?? 'up') as Command

  if (!COMMANDS.includes(command)) {
    console.error(`不支持的迁移命令：${command}，可选值：${COMMANDS.join(' / ')}`)
    exit(1)
  }

  const orm = await getOrm()

  try {
    if (command === 'status') {
      await printStatus(orm)
      return
    }

    if (command === 'create') {
      const { fileName } = await orm.migrator.create()
      if (!fileName) {
        console.log('没有检测到实体变更，无需生成迁移')
        return
      }
      console.log(`已生成迁移文件：${fileName}`)
      return
    }

    if (command === 'down') {
      const reverted = await orm.migrator.down()
      if (reverted.length === 0) {
        console.log('没有可回滚的迁移')
        return
      }
      console.log(`已回滚 ${reverted.length} 个迁移`)
      for (const info of reverted) {
        console.log(`  ↺ ${info.name}`)
      }
      return
    }

    // 目标库不存在时先创建，保证新环境可以直接跑迁移
    await orm.schema.ensureDatabase()
    const applied = await orm.migrator.up()
    if (applied.length === 0) {
      console.log('没有待执行的迁移')
      return
    }
    console.log(`已执行 ${applied.length} 个迁移`)
    for (const info of applied) {
      console.log(`  ✓ ${info.name}`)
    }
  }
  finally {
    await orm.close(true)
  }
}

run()
