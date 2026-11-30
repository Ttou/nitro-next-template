import { defineEntity, p } from '@mikro-orm/core'
import { MailStatusEnumValues, MailTypeEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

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
    attempts: p.integer().default(0),
    messageId: p.string().nullable(),
    providerMessageId: p.string().nullable(),
    errorMsg: p.text().nullable(),
    bizType: p.string().nullable(),
    bizId: p.string().nullable(),
    sentAt: p.datetime().nullable(),
  },
})

export class SysMailLogEntity extends SysMailLogEntitySchema.class {}

SysMailLogEntitySchema.setClass(SysMailLogEntity)
