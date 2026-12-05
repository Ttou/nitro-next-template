/**
 * 系统岗位接口的 DTO：分页查询、增删改与导入结果。
 */
import { z } from 'zod'
import { importResultSchema } from '~shared/dtos/for-api/import-result'
import { sysPostEntityExcludeRelationSchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { dateText, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemPostPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  postKey: optionalText().describe('岗位标识'),
  postName: optionalText().describe('岗位名称'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'IFindSystemPostPageReqDto' }))

export type IFindSystemPostPageReqDto = z.infer<ReturnType<typeof findSystemPostPageReqSchema>>

/** 下拉选择用全量列表，不分页 */
export const findSystemPostListReqSchema = lazySchema(() => defineSchema(z.object({
  postKey: optionalText().describe('岗位标识'),
  postName: optionalText().describe('岗位名称'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
}), { id: 'IFindSystemPostListReqDto' }))

export type IFindSystemPostListReqDto = z.infer<ReturnType<typeof findSystemPostListReqSchema>>

export const findSystemPostPageResSchema = lazySchema(() => pageResSchema('IFindSystemPostPageResDto', sysPostEntityExcludeRelationSchema()))

export type IFindSystemPostPageResDto = z.infer<ReturnType<typeof findSystemPostPageResSchema>>

export const createSystemPostReqSchema = lazySchema(() => defineSchema(z.object({
  postName: requiredText('岗位名称不能为空').describe('岗位名称'),
  postKey: requiredText('岗位标识不能为空').describe('岗位标识'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalText().describe('备注'),
}), { id: 'ICreateSystemPostReqDto' }))

export type ICreateSystemPostReqDto = z.infer<ReturnType<typeof createSystemPostReqSchema>>

export const updateSystemPostReqSchema = lazySchema(() => defineSchema(createSystemPostReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IUpdateSystemPostReqDto' }))

export type IUpdateSystemPostReqDto = z.infer<ReturnType<typeof updateSystemPostReqSchema>>

/**
 * 导入系统岗位响应传输对象
 */
export const importSystemPostResSchema = importResultSchema('ImportSystemPostResDto')

export type ImportSystemPostResDto = z.infer<ReturnType<typeof importSystemPostResSchema>>
