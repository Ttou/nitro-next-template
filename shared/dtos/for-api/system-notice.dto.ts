import { z } from 'zod'
import { sysNoticeEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page.dto'
import { dateText, enumOf, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { NoticeStatusEnumValues, NoticeTypeEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemNoticePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  noticeTitle: optionalText().describe('公告标题'),
  noticeType: optionalEnumOf(NoticeTypeEnumValues, '公告类型枚举值不正确').describe('公告类型'),
  status: optionalEnumOf(NoticeStatusEnumValues, '状态枚举值不正确').describe('状态'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'FindSystemNoticePageReqDto' }))

export type FindSystemNoticePageReqDto = z.infer<ReturnType<typeof findSystemNoticePageReqSchema>>

export const findSystemNoticePageResSchema = lazySchema(() => pageResSchema('FindSystemNoticePageResDto', sysNoticeEntitySchema()))

export type FindSystemNoticePageResDto = z.infer<ReturnType<typeof findSystemNoticePageResSchema>>

export const createSystemNoticeReqSchema = lazySchema(() => defineSchema(z.object({
  noticeTitle: requiredText('公告标题不能为空').describe('公告标题'),
  noticeType: enumOf(NoticeTypeEnumValues, '公告类型枚举值不正确').describe('公告类型'),
  noticeContent: requiredText('公告内容不能为空').describe('公告内容'),
  status: optionalEnumOf(NoticeStatusEnumValues, '状态枚举值不正确').describe('状态'),
  remark: optionalText().describe('备注'),
}), { id: 'CreateSystemNoticeReqDto' }))

export type CreateSystemNoticeReqDto = z.infer<ReturnType<typeof createSystemNoticeReqSchema>>

export const updateSystemNoticeReqSchema = lazySchema(() => defineSchema(createSystemNoticeReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'UpdateSystemNoticeReqDto' }))

export type UpdateSystemNoticeReqDto = z.infer<ReturnType<typeof updateSystemNoticeReqSchema>>
