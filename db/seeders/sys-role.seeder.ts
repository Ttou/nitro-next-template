import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { DataScopeEnum, YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysRoleEntity } from '../entities/index.ts'

export class SysRoleSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    context.adminRole = em.create(SysRoleEntity, {
      roleKey: 'sys.role.admin',
      roleName: '管理员',
      dataScope: DataScopeEnum.ALL,
      isAvailable: YesOrNoEnum.YES,
      remark: '系统管理员，拥有所有菜单权限',
      menus: context.menus,
    })
  }
}
