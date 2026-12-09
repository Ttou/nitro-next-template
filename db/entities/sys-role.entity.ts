import type { Opt } from '@mikro-orm/core'
import type { IDataScopeEnum, IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Collection } from '@mikro-orm/core'
import { Entity, Enum, ManyToMany, Property } from '@mikro-orm/decorators/legacy'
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
@Entity({ tableName: 'sys_role' })
export class SysRoleEntity extends BaseEntity {
  /** 角色标识，全局唯一 */
  @Property({ type: 'string', unique: true })
  roleKey!: string

  @Property({ type: 'string' })
  roleName!: string

  /** 数据范围，默认全部数据 */
  @Enum({
    items: () => DataScopeEnumValues,
    default: DataScopeEnum.ALL,
  })
  dataScope!: Opt<IDataScopeEnum>

  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isAvailable!: IYesOrNoEnum

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null

  /** 自定义数据范围覆盖的部门 */
  @ManyToMany({
    entity: () => SysDeptEntity,
    inversedBy: 'roles',
    owner: true,
    pivotTable: 'rel_role_dept',
    joinColumn: 'role_id',
    inverseJoinColumn: 'dept_id',
  })
  depts = new Collection<SysDeptEntity>(this)

  @ManyToMany({
    entity: () => SysMenuEntity,
    inversedBy: 'roles',
    owner: true,
    pivotTable: 'rel_role_menu',
    joinColumn: 'role_id',
    inverseJoinColumn: 'menu_id',
  })
  menus = new Collection<SysMenuEntity>(this)

  @ManyToMany({
    entity: () => SysUserEntity,
    mappedBy: 'roles',
  })
  users = new Collection<SysUserEntity>(this)
}
