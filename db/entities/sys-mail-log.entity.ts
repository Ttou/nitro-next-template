import { defineEntity, p } from '@mikro-orm/core'
import { MailStatusEnumValues, MailTypeEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 邮件发送日志表 sys_mail_log：记录每次投递的类型、状态与失败原因。
 *
 * mailType / status 建索引，便于按类型与状态统计、重试。
 */
const SysMailLogEntitySchema = defineEntity({
  name: 'SysMailLogEntity',
  tableName: 'sys_mail_log',
  extends: BaseEntity,
  properties: {
    mailType: p.enum(MailTypeEnumValues).index(),
    toAddress: p.text(),
    ccAddress: p.text().nullable(),
    bccAddress: p.text().nullable(),
    subject: p.string().nullable(),
    template: p.string(),
    status: p.enum(MailStatusEnumValues).index(),
    /** 已尝试发送次数，初始为 0 */
    attempts: p.integer().default(0),
    messageId: p.string().nullable(),
    /** 邮件服务商返回的消息 ID，便于到服务商侧回查 */
    providerMessageId: p.string().nullable(),
    errorMsg: p.text().nullable(),
    bizType: p.string().nullable(),
    bizId: p.string().nullable(),
    /** 实际发送成功的时间，未发送时为空 */
    sentAt: p.datetime().nullable(),
  },
})

export class SysMailLogEntity extends SysMailLogEntitySchema.class {}

SysMailLogEntitySchema.setClass(SysMailLogEntity)
