import { defineEntity, p } from '@mikro-orm/core'
import { BaseEntity } from './base.entity.ts'

const SysNoticeReadEntitySchema = defineEntity({
  name: 'SysNoticeReadEntity',
  tableName: 'sys_notice_read',
  extends: BaseEntity,
  uniques: [
    {
      properties: ['userId', 'noticeId'],
    },
  ],
  properties: {
    userId: p.string().index(),
    noticeId: p.string().index(),
    readAt: p.datetime().onCreate(() => new Date()),
  },
})

export class SysNoticeReadEntity extends SysNoticeReadEntitySchema.class {}

SysNoticeReadEntitySchema.setClass(SysNoticeReadEntity)
