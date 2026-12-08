import { defineEntity, p } from '@mikro-orm/core'
import { BaseEntity } from './base.entity.ts'

/**
 * 密码历史表 sys_password_history：保存用户最近若干次的密码哈希。
 *
 * 修改密码时据此校验是否复用了旧密码；userId + createdAt 建索引便于按时间取最近记录。
 */
const SysPasswordHistoryEntitySchema = defineEntity({
  name: 'SysPasswordHistoryEntity',
  tableName: 'sys_password_history',
  extends: BaseEntity,
  indexes: [
    {
      properties: ['userId', 'createdAt'],
    },
  ],
  properties: {
    /** 密码所属用户 ID */
    userId: p.string(),
    passwordHash: p.string(),
  },
})

export class SysPasswordHistoryEntity extends SysPasswordHistoryEntitySchema.class {}

SysPasswordHistoryEntitySchema.setClass(SysPasswordHistoryEntity)
