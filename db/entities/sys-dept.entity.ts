import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysRoleEntity } from './sys-role.entity.ts'
import { SysUserEntity } from './sys-user.entity.ts'

/**
 * 部门表 sys_dept：通过 parentId 自关联成部门树。
 *
 * deptKey 全局唯一；删除为软删除，历史关联数据仍可回溯。
 */
const SysDeptEntitySchema = defineEntity({
  name: 'SysDeptEntity',
  tableName: 'sys_dept',
  extends: BaseEntity,
  properties: {
    /** 父部门 ID，为空表示顶级部门 */
    parentId: p.string().nullable(),
    /** 部门标识，全局唯一 */
    deptKey: p.string().unique(),
    deptName: p.string(),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
    /** 数据范围包含该部门的角色 */
    roles: () => p.manyToMany(SysRoleEntity).mappedBy('depts'),
    /** 归属该部门的用户 */
    users: () => p.manyToMany(SysUserEntity).mappedBy('depts'),
  },
})

export class SysDeptEntity extends SysDeptEntitySchema.class {}

SysDeptEntitySchema.setClass(SysDeptEntity)
