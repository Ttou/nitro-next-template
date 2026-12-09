import type { Opt } from '@mikro-orm/core'
import type { IMenuTypeEnum, IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Collection } from '@mikro-orm/core'
import { Entity, Enum, ManyToMany, Property } from '@mikro-orm/decorators/legacy'
import { MenuTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysRoleEntity } from './sys-role.entity.ts'

/**
 * 菜单表 sys_menu：通过 parentId 自关联成菜单树。
 *
 * menuKey 全局唯一且与权限标识一致；目录 / 菜单 / 按钮共用一张表，由 menuType 区分。
 */
@Entity({ tableName: 'sys_menu' })
export class SysMenuEntity extends BaseEntity {
  @Property({ type: 'string', nullable: true })
  parentId?: string | null

  @Property({ type: 'string' })
  menuName!: string

  @Property({ type: 'string', unique: true })
  menuKey!: string

  @Enum({
    items: () => MenuTypeEnumValues,
  })
  menuType!: IMenuTypeEnum

  /** 同级排序号，升序显示 */
  @Property({ type: 'integer' })
  orderNum!: number

  @Property({ type: 'string', nullable: true })
  path?: string | null

  @Property({ type: 'string', nullable: true })
  component?: string | null

  @Property({ type: 'string', nullable: true })
  redirect?: string | null

  @Property({ type: 'string', nullable: true })
  icon?: string | null

  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isAvailable!: IYesOrNoEnum

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Enum({
    items: () => YesOrNoEnumValues,
    nullable: true,
  })
  isCache?: IYesOrNoEnum | null

  @Enum({
    items: () => YesOrNoEnumValues,
    nullable: true,
  })
  isFrame?: IYesOrNoEnum | null

  @Enum({
    items: () => YesOrNoEnumValues,
    nullable: true,
  })
  isVisible?: IYesOrNoEnum | null

  @Property({ type: 'string', nullable: true })
  remark?: string | null

  /** 拥有该菜单权限的角色 */
  @ManyToMany({
    entity: () => SysRoleEntity,
    mappedBy: 'menus',
  })
  roles = new Collection<SysRoleEntity>(this)
}
