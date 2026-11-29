import type { z } from 'zod'
import { sysOperLogEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page.dto'
import { dateText, optionalEnumOf, optionalText } from '~shared/dtos/zod'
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
}), { id: 'FindMonitorOperLogPageReqDto' }))

export type FindMonitorOperLogPageReqDto = z.infer<ReturnType<typeof findMonitorOperLogPageReqSchema>>

export const findMonitorOperLogPageResSchema = lazySchema(() => pageResSchema('FindMonitorOperLogPageResDto', sysOperLogEntitySchema()))

export type FindMonitorOperLogPageResDto = z.infer<ReturnType<typeof findMonitorOperLogPageResSchema>>
