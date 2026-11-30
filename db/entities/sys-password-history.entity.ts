import { defineEntity, p } from '@mikro-orm/core'
import { BaseEntity } from './base.entity.ts'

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
    userId: p.string(),
    passwordHash: p.string(),
  },
})

export class SysPasswordHistoryEntity extends SysPasswordHistoryEntitySchema.class {}

SysPasswordHistoryEntitySchema.setClass(SysPasswordHistoryEntity)
