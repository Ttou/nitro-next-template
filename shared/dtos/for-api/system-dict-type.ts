/**
 * 字典类型接口的 DTO：分页查询、增删改、按类型查字典项与导入结果。
 */
import { z } from 'zod'
import { importResultSchema } from '~shared/dtos/for-api/import-result'
import { sysDictDataEntitySchema, sysDictTypeEntitySchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemDictTypePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  dictName: optionalText().describe('字典名称'),
  dictType: optionalText().describe('字典类型'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindSystemDictTypePageReqDto' }))

export type IFindSystemDictTypePageReqDto = z.infer<ReturnType<typeof findSystemDictTypePageReqSchema>>

export const findSystemDictTypePageResSchema = lazySchema(() => pageResSchema('IFindSystemDictTypePageResDto', sysDictTypeEntitySchema()))

export type IFindSystemDictTypePageResDto = z.infer<ReturnType<typeof findSystemDictTypePageResSchema>>

export const createSystemDictTypeReqSchema = lazySchema(() => defineSchema(z.object({
  dictName: requiredText('字典名称不能为空').describe('字典名称'),
  dictType: requiredText('字典类型不能为空').describe('字典类型'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  remark: optionalText().describe('备注'),
}), { id: 'ICreateSystemDictTypeReqDto' }))

export type ICreateSystemDictTypeReqDto = z.infer<ReturnType<typeof createSystemDictTypeReqSchema>>

export const updateSystemDictTypeReqSchema = lazySchema(() => defineSchema(createSystemDictTypeReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IUpdateSystemDictTypeReqDto' }))

export type IUpdateSystemDictTypeReqDto = z.infer<ReturnType<typeof updateSystemDictTypeReqSchema>>

// 查询参数需要内联的 object schema 才能被展开成逐个 query 参数，因此不设 id
export const findSystemDictDetailByKeyReqSchema = lazySchema(() => z.object({
  dictType: requiredText('字典类型不能为空').describe('字典类型'),
}))

export type IFindSystemDictDetailByKeyReqDto = z.infer<ReturnType<typeof findSystemDictDetailByKeyReqSchema>>

export const findSystemDictDetailByKeyResSchema = lazySchema(() => defineSchema(sysDictDataEntitySchema(), { id: 'IFindSystemDictDetailByKeyResDto' }))

export type IFindSystemDictDetailByKeyResDto = z.infer<ReturnType<typeof findSystemDictDetailByKeyResSchema>>

/**
 * 导入系统字典类型响应传输对象
 */
export const importSystemDictTypeResSchema = importResultSchema('ImportSystemDictTypeResDto')

export type ImportSystemDictTypeResDto = z.infer<ReturnType<typeof importSystemDictTypeResSchema>>
