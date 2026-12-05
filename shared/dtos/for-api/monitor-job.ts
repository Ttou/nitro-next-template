/**
 * 定时任务接口的 DTO：分页、任务处理器选项、新增、修改、启停与手动执行。
 */
import { z } from 'zod'
import { sysJobEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, enumOf, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findMonitorJobPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  jobName: optionalText().describe('任务名称'),
  jobKey: optionalText().describe('任务处理器'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '启用状态枚举值不正确').describe('是否启用'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindMonitorJobPageReqDto' }))

export type IFindMonitorJobPageReqDto = z.infer<ReturnType<typeof findMonitorJobPageReqSchema>>

export const findMonitorJobPageResSchema = lazySchema(() => pageResSchema('IFindMonitorJobPageResDto', sysJobEntitySchema()))

export type IFindMonitorJobPageResDto = z.infer<ReturnType<typeof findMonitorJobPageResSchema>>

/** 可调度的内置任务处理器，供新增/编辑表单选择 */
export const findMonitorJobTaskOptionsResSchema = lazySchema(() => defineSchema(z.array(z.object({
  jobKey: z.string().describe('任务处理器'),
  jobName: z.string().describe('任务名称'),
})), { id: 'IFindMonitorJobTaskOptionsResDto' }))

export type IFindMonitorJobTaskOptionsResDto = z.infer<ReturnType<typeof findMonitorJobTaskOptionsResSchema>>

export const createMonitorJobReqSchema = lazySchema(() => defineSchema(z.object({
  jobName: requiredText('任务名称不能为空').describe('任务名称'),
  jobKey: requiredText('任务处理器不能为空').describe('任务处理器'),
  cronExpression: requiredText('Cron 表达式不能为空').max(120, { error: 'Cron 表达式不能超过120个字符' }).describe('Cron 表达式'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '启用状态枚举值不正确').describe('是否启用'),
  remark: optionalText().describe('备注'),
}), { id: 'ICreateMonitorJobReqDto' }))

export type ICreateMonitorJobReqDto = z.infer<ReturnType<typeof createMonitorJobReqSchema>>

export const updateMonitorJobReqSchema = lazySchema(() => defineSchema(createMonitorJobReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IUpdateMonitorJobReqDto' }))

export type IUpdateMonitorJobReqDto = z.infer<ReturnType<typeof updateMonitorJobReqSchema>>

export const updateMonitorJobAvailableReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('ID'),
  isAvailable: enumOf(YesOrNoEnumValues, '启用状态枚举值不正确').describe('是否启用'),
}), { id: 'IUpdateMonitorJobAvailableReqDto' }))

export type IUpdateMonitorJobAvailableReqDto = z.infer<ReturnType<typeof updateMonitorJobAvailableReqSchema>>

export const runMonitorJobReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IRunMonitorJobReqDto' }))

export type IRunMonitorJobReqDto = z.infer<ReturnType<typeof runMonitorJobReqSchema>>
