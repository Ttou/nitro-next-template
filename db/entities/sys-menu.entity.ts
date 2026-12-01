import { defineEntity, p } from '@mikro-orm/core'
import { MenuTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysRoleEntity } from './sys-role.entity.ts'

/**
 * 菜单表 sys_menu：通过 parentId 自关联成菜单树。
 *
 * menuKey 全局唯一且与权限标识一致；目录 / 菜单 / 按钮共用一张表，由 menuType 区分。
 */
const SysMenuEntitySchema = defineEntity({
  name: 'SysMenuEntity',
  tableName: 'sys_menu',
  extends: BaseEntity,
  properties: {
    parentId: p.string().nullable(),
    menuName: p.string(),
    menuKey: p.string().unique(),
    menuType: p.enum(MenuTypeEnumValues),
    /** 同级排序号，升序显示 */
    orderNum: p.integer(),
    path: p.string().nullable(),
    component: p.string().nullable(),
    redirect: p.string().nullable(),
    icon: p.string().nullable(),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    isCache: p.enum(YesOrNoEnumValues).nullable(),
    isFrame: p.enum(YesOrNoEnumValues).nullable(),
    isVisible: p.enum(YesOrNoEnumValues).nullable(),
    remark: p.string().nullable(),
    /** 拥有该菜单权限的角色 */
    roles: () => p.manyToMany(SysRoleEntity).mappedBy('menus'),
  },
})

export class SysMenuEntity extends SysMenuEntitySchema.class {}

SysMenuEntitySchema.setClass(SysMenuEntity)
