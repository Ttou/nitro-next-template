import { defineEntity, p } from '@mikro-orm/core'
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
const SysUserEntitySchema = defineEntity({
  name: 'SysUserEntity',
  tableName: 'sys_user',
  extends: BaseEntity,
  properties: {
    /** 账号，全局唯一 */
    userName: p.string().unique(),
    nickName: p.string(),
    /** 密码哈希，禁止存明文 */
    password: p.string(),
    /** 最近一次修改密码的时间，为空时按创建时间计算有效期 */
    passwordUpdatedAt: p.datetime().nullable(),
    email: p.string().nullable().unique(),
    phone: p.string().nullable(),
    sex: p.string().nullable(),
    avatar: p.string().nullable(),
    isAvailable: p.enum(YesOrNoEnumValues),
    /** 自助注册用户需通过邮箱激活；管理员创建的用户默认已激活 */
    isEmailVerified: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.YES),
    /** 软删除标记 */
    isDelete: p.enum(YesOrNoEnumValues),
    remark: p.string().nullable(),
    /** 用户归属的部门 */
    depts: () => p.manyToMany(SysDeptEntity)
      .inversedBy('users')
      .owner()
      .ref()
      .pivotTable('rel_user_dept')
      .joinColumn('user_id')
      .inverseJoinColumn('dept_id'),
    /** 用户被授予的岗位 */
    posts: () => p.manyToMany(SysPostEntity)
      .inversedBy('users')
      .owner()
      .ref()
      .pivotTable('rel_user_post')
      .joinColumn('user_id')
      .inverseJoinColumn('post_id'),
    /** 用户拥有的角色 */
    roles: () => p.manyToMany(SysRoleEntity)
      .inversedBy('users')
      .owner()
      .ref()
      .pivotTable('rel_user_role')
      .joinColumn('user_id')
      .inverseJoinColumn('role_id'),
  },
})

export class SysUserEntity extends SysUserEntitySchema.class {}

SysUserEntitySchema.setClass(SysUserEntity)
