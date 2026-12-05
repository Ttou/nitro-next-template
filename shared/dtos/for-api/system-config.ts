/**
 * 系统参数接口的 DTO：按 key 查询、分页查询、新增、修改与导入结果。
 */
import { z } from 'zod'
import { importResultSchema } from '~shared/dtos/for-api/import-result'
import { sysConfigEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

// 查询参数需要内联的 object schema 才能被展开成逐个 query 参数，因此不设 id
export const findSystemConfigByKeyReqSchema = lazySchema(() => z.object({
  configKey: requiredText('参数键名不能为空').describe('参数键名'),
}))

export type IFindSystemConfigByKeyReqDto = z.infer<ReturnType<typeof findSystemConfigByKeyReqSchema>>

export const findSystemConfigPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  configName: optionalText().describe('参数名称'),
  configKey: optionalText().describe('参数标识'),
  isBuiltin: optionalEnumOf(YesOrNoEnumValues, '内置参数枚举值不正确').describe('是否内置参数'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindSystemConfigPageReqDto' }))

export type IFindSystemConfigPageReqDto = z.infer<ReturnType<typeof findSystemConfigPageReqSchema>>

export const findSystemConfigPageResSchema = lazySchema(() => pageResSchema('IFindSystemConfigPageResDto', sysConfigEntitySchema()))

export type IFindSystemConfigPageResDto = z.infer<ReturnType<typeof findSystemConfigPageResSchema>>

export const createSystemConfigReqSchema = lazySchema(() => defineSchema(z.object({
  configName: requiredText('参数名称不能为空').describe('参数名称'),
  configKey: requiredText('参数标识不能为空').describe('参数标识'),
  configValue: requiredText('参数键值不能为空').describe('参数键值'),
  isBuiltin: optionalEnumOf(YesOrNoEnumValues, '内置参数枚举值不正确').describe('是否内置参数'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalText().describe('备注'),
}), { id: 'ICreateSystemConfigReqDto' }))

export type ICreateSystemConfigReqDto = z.infer<ReturnType<typeof createSystemConfigReqSchema>>

export const updateSystemConfigReqSchema = lazySchema(() => defineSchema(createSystemConfigReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IUpdateSystemConfigReqDto' }))

export type IUpdateSystemConfigReqDto = z.infer<ReturnType<typeof updateSystemConfigReqSchema>>

/**
 * 导入系统配置响应传输对象
 */
export const importSystemConfigResSchema = importResultSchema('ImportSystemConfigResDto')

export type ImportSystemConfigResDto = z.infer<ReturnType<typeof importSystemConfigResSchema>>
