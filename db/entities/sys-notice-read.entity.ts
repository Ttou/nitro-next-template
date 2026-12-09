import type { Opt } from '@mikro-orm/core'
import { Entity, Property, Unique } from '@mikro-orm/decorators/legacy'
import { BaseEntity } from './base.entity.ts'

/**
 * 公告已读记录表 sys_notice_read：一条记录表示某用户读过某公告。
 *
 * userId + noticeId 唯一，用于统计当前用户的未读公告数。
 */
@Entity({ tableName: 'sys_notice_read' })
@Unique({
  properties: ['userId', 'noticeId'],
})
export class SysNoticeReadEntity extends BaseEntity {
  /** 用户 ID，索引用于按用户批量查已读 */
  @Property({ type: 'string', index: true })
  userId!: string

  @Property({ type: 'string', index: true })
  noticeId!: string

  /** 首次标记为已读的时间，写入时自动生成 */
  @Property({
    type: 'datetime',
    onCreate: () => new Date(),
  })
  readAt!: Opt<Date>
}
