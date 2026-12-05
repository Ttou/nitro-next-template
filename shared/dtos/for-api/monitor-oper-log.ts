/**
 * 操作日志接口的 DTO：分页查询与详情查询。
 */
import { z } from 'zod'
import { sysOperLogEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, optionalEnumOf, optionalText, uuid } from '~shared/dtos/zod'
import { OperLogBusinessTypeEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 分页查询操作日志请求
 */
export const findMonitorOperLogPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  title: optionalText().describe('操作模块'),
  operName: optionalText().describe('操作人'),
  businessType: optionalEnumOf(OperLogBusinessTypeEnumValues, '业务类型不正确').describe('业务类型'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindMonitorOperLogPageReqDto' }))

export type IFindMonitorOperLogPageReqDto = z.infer<ReturnType<typeof findMonitorOperLogPageReqSchema>>

export const findMonitorOperLogPageResSchema = lazySchema(() => pageResSchema('IFindMonitorOperLogPageResDto', sysOperLogEntitySchema()))

export type IFindMonitorOperLogPageResDto = z.infer<ReturnType<typeof findMonitorOperLogPageResSchema>>

/**
 * 查询操作日志详情请求
 */
export const findMonitorOperLogDetailReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('日志ID格式不正确').describe('日志ID'),
}), { id: 'IFindMonitorOperLogDetailReqDto' }))

export type IFindMonitorOperLogDetailReqDto = z.infer<ReturnType<typeof findMonitorOperLogDetailReqSchema>>

export const findMonitorOperLogDetailResSchema = lazySchema(() => defineSchema(sysOperLogEntitySchema(), { id: 'IFindMonitorOperLogDetailResDto' }))

export type IFindMonitorOperLogDetailResDto = z.infer<ReturnType<typeof findMonitorOperLogDetailResSchema>>
