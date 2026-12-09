import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Collection } from '@mikro-orm/core'
import { Entity, Enum, ManyToMany, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysDeptEntity } from './sys-dept.entity.ts'
import { SysPostEntity } from './sys-post.entity.ts'
import { SysRoleEntity } from './sys-role.entity.ts'

/**
 * 用户表 sys_user：userName 全局唯一，密码以哈希存储。
 *
 * 删除为软删除；用户与部门、岗位、角色均为多对多关联。
 */
@Entity({ tableName: 'sys_user' })
export class SysUserEntity extends BaseEntity {
  /** 账号，全局唯一 */
  @Property({ type: 'string', unique: true })
  userName!: string

  @Property({ type: 'string' })
  nickName!: string

  /** 密码哈希，禁止存明文 */
  @Property({ type: 'string' })
  password!: string

  /** 最近一次修改密码的时间，为空时按创建时间计算有效期 */
  @Property({ type: 'datetime', nullable: true })
  passwordUpdatedAt?: Date | null

  @Property({ type: 'string', nullable: true, unique: true })
  email?: string | null

  @Property({ type: 'string', nullable: true })
  phone?: string | null

  @Property({ type: 'string', nullable: true })
  sex?: string | null

  @Property({ type: 'string', nullable: true })
  avatar?: string | null

  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isAvailable!: IYesOrNoEnum

  /** 自助注册用户需通过邮箱激活；管理员创建的用户默认已激活 */
  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.YES,
  })
  isEmailVerified!: Opt<IYesOrNoEnum>

  /** 软删除标记 */
  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isDelete!: IYesOrNoEnum

  @Property({ type: 'string', nullable: true })
  remark?: string | null

  /** 用户归属的部门 */
  @ManyToMany({
    entity: () => SysDeptEntity,
    inversedBy: 'users',
    owner: true,
    pivotTable: 'rel_user_dept',
    joinColumn: 'user_id',
    inverseJoinColumn: 'dept_id',
  })
  depts = new Collection<SysDeptEntity>(this)

  /** 用户被授予的岗位 */
  @ManyToMany({
    entity: () => SysPostEntity,
    inversedBy: 'users',
    owner: true,
    pivotTable: 'rel_user_post',
    joinColumn: 'user_id',
    inverseJoinColumn: 'post_id',
  })
  posts = new Collection<SysPostEntity>(this)

  /** 用户拥有的角色 */
  @ManyToMany({
    entity: () => SysRoleEntity,
    inversedBy: 'users',
    owner: true,
    pivotTable: 'rel_user_role',
    joinColumn: 'user_id',
    inverseJoinColumn: 'role_id',
  })
  roles = new Collection<SysRoleEntity>(this)
}
