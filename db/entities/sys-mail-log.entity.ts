import type { Opt } from '@mikro-orm/core'
import type { IMailStatusEnum, IMailTypeEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { MailStatusEnumValues, MailTypeEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 邮件发送日志表 sys_mail_log：记录每次投递的类型、状态与失败原因。
 *
 * mailType / status 建索引，便于按类型与状态统计、重试。
 */
@Entity({ tableName: 'sys_mail_log' })
export class SysMailLogEntity extends BaseEntity {
  @Enum({
    items: () => MailTypeEnumValues,
    index: true,
  })
  mailType!: IMailTypeEnum

  @Property({ type: 'text' })
  toAddress!: string

  @Property({ type: 'text', nullable: true })
  ccAddress?: string | null

  @Property({ type: 'text', nullable: true })
  bccAddress?: string | null

  @Property({ type: 'string', nullable: true })
  subject?: string | null

  @Property({ type: 'string' })
  template!: string

  @Enum({
    items: () => MailStatusEnumValues,
    index: true,
  })
  status!: IMailStatusEnum

  /** 已尝试发送次数，初始为 0 */
  @Property({ type: 'integer', default: 0 })
  attempts!: Opt<number>

  @Property({ type: 'string', nullable: true })
  messageId?: string | null

  /** 邮件服务商返回的消息 ID，便于到服务商侧回查 */
  @Property({ type: 'string', nullable: true })
  providerMessageId?: string | null

  @Property({ type: 'text', nullable: true })
  errorMsg?: string | null

  @Property({ type: 'string', nullable: true })
  bizType?: string | null

  @Property({ type: 'string', nullable: true })
  bizId?: string | null

  /** 实际发送成功的时间，未发送时为空 */
  @Property({ type: 'datetime', nullable: true })
  sentAt?: Date | null
}
