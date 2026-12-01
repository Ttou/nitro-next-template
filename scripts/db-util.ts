import { env } from 'node:process'
import { MikroORM } from '@mikro-orm/core'
import { Migrator } from '@mikro-orm/migrations'
import { MySqlDriver } from '@mikro-orm/mysql'
import * as entities from '../db/entities/index.ts'
import { resolve } from './util.ts'

/**
 * 脚本侧 MikroORM 连接：供建表、迁移与种子脚本共用。
 *
 * 默认连接本地开发库；部署环境可通过 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME 覆盖，
 * 迁移脚本据此在生产库上执行。
 */
export async function getOrm() {
  return await MikroORM.init({
    driver: MySqlDriver,
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD ?? 'root',
    dbName: env.DB_NAME || 'nitro_template',
    debug: true,
    entities: Object.values(entities),
    // 注册迁移扩展后 orm.migrator 才可用；迁移文件与快照统一放在 db/migrations
    extensions: [Migrator],
    migrations: {
      path: resolve('db/migrations'),
      pathTs: resolve('db/migrations'),
      glob: '!(*.d).{js,ts}',
      transactional: true,
      // 同一批次的迁移要么全部成功要么全部回滚，避免半成品结构
      allOrNothing: true,
      emit: 'ts',
      // 迁移目录下生成 schema 快照，pnpm db:migrate:create 据此对比出增量变更；
      // 固定快照文件名，避免随 DB_NAME 变化导致快照找不到而重复生成全量建表迁移
      snapshot: true,
      snapshotName: '.snapshot-nitro_template',
    },
  })
}
