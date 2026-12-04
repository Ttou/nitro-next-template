import type { Database } from '../database.ts'
import { getRandomValues } from 'node:crypto'
import { bcrypt } from 'hash-wasm'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'
import { relUserRole, sysUser } from '../schema/index.ts'

/**
 * 用户种子数据：创建内置管理员账号。
 *
 * 密码按初始密码用 bcrypt 动态加密，成本因子与后端 HashService 保持一致。
 */
export async function seedSysUser(
  db: Database,
  initPassword: string,
  adminRoleId: string,
  sex: string,
) {
  // 与后端 HashService.bcryptCrypto 保持一致，按初始密码动态生成 bcrypt 密文
  const password = await bcrypt({
    password: initPassword,
    salt: getRandomValues(new Uint8Array(16)),
    costFactor: 10,
  })

  const admin = {
    id: generateId(),
    userName: 'admin',
    nickName: '若依',
    password,
    email: '1361572192@qq.com',
    sex,
    isAvailable: YesOrNoEnum.YES,
    isDelete: YesOrNoEnum.NO,
  }

  await db.insert(sysUser).values(admin)
  await db.insert(relUserRole).values({ userId: admin.id, roleId: adminRoleId })
}
