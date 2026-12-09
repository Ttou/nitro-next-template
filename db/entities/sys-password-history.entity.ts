import { Entity, Index, Property } from '@mikro-orm/decorators/legacy'
import { BaseEntity } from './base.entity.ts'

/**
 * 密码历史表 sys_password_history：保存用户最近若干次的密码哈希。
 *
 * 修改密码时据此校验是否复用了旧密码；userId + createdAt 建索引便于按时间取最近记录。
 */
@Entity({ tableName: 'sys_password_history' })
@Index({
  properties: ['userId', 'createdAt'],
})
export class SysPasswordHistoryEntity extends BaseEntity {
  /** 密码所属用户 ID */
  @Property({ type: 'string' })
  userId!: string

  @Property({ type: 'string' })
  passwordHash!: string
}
