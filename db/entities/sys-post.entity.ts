import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'
import { SysUserEntity } from './sys-user.entity.ts'

/**
 * 岗位表 sys_post：postKey 全局唯一；用户可被授予多个岗位。
 */
const SysPostEntitySchema = defineEntity({
  name: 'SysPostEntity',
  tableName: 'sys_post',
  extends: BaseEntity,
  properties: {
    /** 岗位标识，全局唯一 */
    postKey: p.string().unique(),
    postName: p.string(),
    isAvailable: p.enum(YesOrNoEnumValues),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
    /** 被授予该岗位的用户 */
    users: () => p.manyToMany(SysUserEntity).mappedBy('posts'),
  },
})

export class SysPostEntity extends SysPostEntitySchema.class {}

SysPostEntitySchema.setClass(SysPostEntity)
