import { defineEntity, p } from '@mikro-orm/core'
import { DataScopeEnum, DataScopeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysDeptEntity } from './sys-dept.entity.ts'
import { SysMenuEntity } from './sys-menu.entity.ts'
import { SysUserEntity } from './sys-user.entity.ts'

/**
 * 角色表 sys_role：roleKey 全局唯一，dataScope 决定可见数据范围。
 *
 * 角色与菜单、部门、用户均为多对多；depts 仅在 dataScope 为自定义时生效。
 */
const SysRoleEntitySchema = defineEntity({
  name: 'SysRoleEntity',
  tableName: 'sys_role',
  extends: BaseEntity,
  properties: {
    /** 角色标识，全局唯一 */
    roleKey: p.string().unique(),
    roleName: p.string(),
    /** 数据范围，默认全部数据 */
    dataScope: p.enum(DataScopeEnumValues).default(DataScopeEnum.ALL),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
    /** 自定义数据范围覆盖的部门 */
    depts: () => p.manyToMany(SysDeptEntity)
      .inversedBy('roles')
      .owner()
      .ref()
      .pivotTable('rel_role_dept')
      .joinColumn('role_id')
      .inverseJoinColumn('dept_id'),
    menus: () => p.manyToMany(SysMenuEntity)
      .inversedBy('roles')
      .owner()
      .ref()
      .pivotTable('rel_role_menu')
      .joinColumn('role_id')
      .inverseJoinColumn('menu_id'),
    users: () => p.manyToMany(SysUserEntity).mappedBy('roles'),
  },
})

export class SysRoleEntity extends SysRoleEntitySchema.class {}

SysRoleEntitySchema.setClass(SysRoleEntity)
