import type { Database } from '../database.ts'
import { DataScopeEnum, YesOrNoEnum } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'
import { relRoleMenu, sysRole } from '../schema/index.ts'

/**
 * 角色种子数据：内置管理员与普通用户两个角色。
 *
 * 管理员拥有全部菜单，普通用户不带任何菜单（个人中心、消息中心为登录后公共页面）。
 */
export async function seedSysRole(
  db: Database,
  menus: { id: string }[],
) {
  const adminRole = {
    id: generateId(),
    roleKey: 'sys.role.admin',
    roleName: '管理员',
    dataScope: DataScopeEnum.ALL,
    isAvailable: YesOrNoEnum.YES,
    remark: '系统管理员，拥有所有菜单权限',
  }
  const userRole = {
    id: generateId(),
    roleKey: 'sys.role.user',
    roleName: '普通用户',
    dataScope: DataScopeEnum.SELF,
    isAvailable: YesOrNoEnum.YES,
    remark: '自助注册用户的默认角色，无菜单权限',
  }

  await db.insert(sysRole).values([adminRole, userRole])

  await db.insert(relRoleMenu).values(
    menus.map(menu => ({ roleId: adminRole.id, menuId: menu.id })),
  )

  return { adminRole, userRole }
}
