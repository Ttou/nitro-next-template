import { defineEntity, p } from '@mikro-orm/core'
import { BaseEntity } from './base.entity.ts'

/**
 * 公告已读记录表 sys_notice_read：一条记录表示某用户读过某公告。
 *
 * userId + noticeId 唯一，用于统计当前用户的未读公告数。
 */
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
    /** 用户 ID，索引用于按用户批量查已读 */
    userId: p.string().index(),
    noticeId: p.string().index(),
    /** 首次标记为已读的时间，写入时自动生成 */
    readAt: p.datetime().onCreate(() => new Date()),
  },
})

export class SysNoticeReadEntity extends SysNoticeReadEntitySchema.class {}

SysNoticeReadEntitySchema.setClass(SysNoticeReadEntity)
