import type { SysMailLogEntity } from '~db/entities/sys-mail-log.entity'
import type { EntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { MailStatusEnumValues, MailTypeEnumValues } from '~shared/enums'
import { dateTimeField, defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base.dto'

/**
 * 邮件发送日志
 */
export const sysMailLogEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  mailType: enumField(MailTypeEnumValues).describe('邮件类型'),
  toAddress: z.string().describe('收件人'),
  ccAddress: z.string().nullish().describe('抄送人'),
  bccAddress: z.string().nullish().describe('密送人'),
  subject: z.string().nullish().describe('邮件主题'),
  template: z.string().describe('模板名'),
  status: enumField(MailStatusEnumValues).describe('发送状态'),
  attempts: z.number().describe('尝试次数'),
  messageId: z.string().nullish().describe('Message-ID'),
  providerMessageId: z.string().nullish().describe('服务商消息 ID'),
  errorMsg: z.string().nullish().describe('失败原因'),
  bizType: z.string().nullish().describe('业务类型'),
  bizId: z.string().nullish().describe('业务主键'),
  sentAt: dateTimeField('发送时间').nullish().describe('发送时间'),
}), { id: 'SysMailLogEntityDto' })) satisfies EntityDtoSchema<SysMailLogEntity>))

export type SysMailLogEntityDto = z.infer<ReturnType<typeof sysMailLogEntitySchema>>
