/**
 * 调度日志接口的 DTO：分页查询。
 */
import type { z } from 'zod'
import { sysJobLogEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, optionalEnumOf, optionalText } from '~shared/dtos/zod'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findMonitorJobLogPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  jobName: optionalText().describe('任务名称'),
  jobKey: optionalText().describe('任务处理器'),
  triggerType: optionalEnumOf(JobTriggerTypeEnumValues, '执行方式枚举值不正确').describe('执行方式'),
  status: optionalEnumOf(JobRunStatusEnumValues, '执行状态枚举值不正确').describe('执行状态'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindMonitorJobLogPageReqDto' }))

export type IFindMonitorJobLogPageReqDto = z.infer<ReturnType<typeof findMonitorJobLogPageReqSchema>>

export const findMonitorJobLogPageResSchema = lazySchema(() => pageResSchema('IFindMonitorJobLogPageResDto', sysJobLogEntitySchema()))

export type IFindMonitorJobLogPageResDto = z.infer<ReturnType<typeof findMonitorJobLogPageResSchema>>
