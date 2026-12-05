/**
 * 邮件日志接口的 DTO：分页查询与测试邮件发送。
 */
import { z } from 'zod'
import { sysMailLogEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, emailText, optionalEnumOf, optionalText } from '~shared/dtos/zod'
import { MailStatusEnumValues, MailTypeEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 分页查询邮件日志请求
 */
export const findSystemMailLogPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  toAddress: optionalText().describe('收件人'),
  mailType: optionalEnumOf(MailTypeEnumValues, '邮件类型枚举值不正确').describe('邮件类型'),
  status: optionalEnumOf(MailStatusEnumValues, '发送状态枚举值不正确').describe('发送状态'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindSystemMailLogPageReqDto' }))

export type IFindSystemMailLogPageReqDto = z.infer<ReturnType<typeof findSystemMailLogPageReqSchema>>

export const findSystemMailLogPageResSchema = lazySchema(() => pageResSchema('IFindSystemMailLogPageResDto', sysMailLogEntitySchema()))

export type IFindSystemMailLogPageResDto = z.infer<ReturnType<typeof findSystemMailLogPageResSchema>>

/**
 * 发送测试邮件请求
 */
export const sendTestMailReqSchema = lazySchema(() => defineSchema(z.object({
  to: emailText('收件邮箱格式不正确').describe('收件邮箱'),
}), { id: 'ISendTestMailReqDto' }))

export type ISendTestMailReqDto = z.infer<ReturnType<typeof sendTestMailReqSchema>>

/**
 * 发送测试邮件响应
 */
export const sendTestMailResSchema = lazySchema(() => defineSchema(z.object({
  messageId: z.string().describe('Message-ID'),
  providerMessageId: z.string().optional().describe('服务商消息 ID'),
  accepted: z.array(z.string()).describe('已接受的收件人'),
  attempts: z.number().describe('尝试次数'),
}), { id: 'ISendTestMailResDto' }))

export type ISendTestMailResDto = z.infer<ReturnType<typeof sendTestMailResSchema>>
