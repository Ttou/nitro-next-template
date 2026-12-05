import type { Database } from '../database.ts'
import { seedSysConfig } from './sys-config.seeder.ts'
import { seedSysDept } from './sys-dept.seeder.ts'
import { seedSysDictData } from './sys-dict-data.seeder.ts'
import { seedSysDictType } from './sys-dict-type.seeder.ts'
import { seedSysJob } from './sys-job.seeder.ts'
import { seedSysMenu } from './sys-menu.seeder.ts'
import { seedSysPost } from './sys-post.seeder.ts'
import { seedSysRole } from './sys-role.seeder.ts'
import { seedSysUser } from './sys-user.seeder.ts'

/**
 * 种子数据总入口：按外键依赖顺序依次执行各表 Seeder，由 `pnpm db:seed` 调用。
 *
 * 顺序不可随意调整：有外键或数据依赖的表必须排在引用它的表之前。
 * 返回本次随机生成的初始密码，由调用方打印给使用者。
 */
export async function seedDatabase(db: Database) {
  const { initPassword } = await seedSysConfig(db)
  const { sexDictType } = await seedSysDictType(db)
  const { sexMaleDictData } = await seedSysDictData(db, sexDictType.dictType)
  await seedSysJob(db)
  const { menus } = await seedSysMenu(db)
  await seedSysPost(db)
  const { adminRole } = await seedSysRole(db, menus)
  await seedSysDept(db)
  await seedSysUser(db, initPassword, adminRole.id, sexMaleDictData.dictValue)

  return { initPassword }
}
