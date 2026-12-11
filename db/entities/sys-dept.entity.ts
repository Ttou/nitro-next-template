import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Collection } from '@mikro-orm/core'
import { Entity, Enum, ManyToMany, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysRoleEntity } from './sys-role.entity.ts'
import { SysUserEntity } from './sys-user.entity.ts'

/**
 * 部门表 sys_dept：通过 parentId 自关联成部门树。
 *
 * deptKey 全局唯一；删除为软删除，历史关联数据仍可回溯。
 */
@Entity({ tableName: 'sys_dept' })
export class SysDeptEntity extends BaseEntity {
  /** 父部门 ID，为空表示顶级部门 */
  @Property({ type: 'string', nullable: true })
  parentId?: string | null

  /** 部门标识，全局唯一 */
  @Property({ type: 'string', unique: true })
  deptKey!: string

  @Property({ type: 'string' })
  deptName!: string

  /** 部门负责人：审批节点「部门主管」按发起人部门向上查找负责人 */
  @Property({ type: 'string', nullable: true })
  leaderUserId?: string | null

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

  /** 数据范围包含该部门的角色 */
  @ManyToMany({
    entity: () => SysRoleEntity,
    mappedBy: 'depts',
  })
  roles = new Collection<SysRoleEntity>(this)

  /** 归属该部门的用户 */
  @ManyToMany({
    entity: () => SysUserEntity,
    mappedBy: 'depts',
  })
  users = new Collection<SysUserEntity>(this)
}
