/**
 * 系统部门接口的 DTO：列表查询、增删改与导入结果。
 */
import { z } from 'zod'
import { importResultSchema } from '~shared/dtos/for-api/import-result'
import { optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemDeptListReqSchema = lazySchema(() => defineSchema(z.object({
  deptName: optionalText().describe('部门名称'),
  deptKey: optionalText().describe('部门标识'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
}), { id: 'IFindSystemDeptListReqDto' }))

export type IFindSystemDeptListReqDto = z.infer<ReturnType<typeof findSystemDeptListReqSchema>>

export const createSystemDeptReqSchema = lazySchema(() => defineSchema(z.object({
  parentId: uuid('父部门ID格式不正确').nullish().transform(value => value ?? undefined).describe('父部门ID'),
  deptName: requiredText('部门名称不能为空').describe('部门名称'),
  deptKey: requiredText('部门标识不能为空').describe('部门标识'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  remark: optionalText().describe('备注'),
}), { id: 'ICreateSystemDeptReqDto' }))

export type ICreateSystemDeptReqDto = z.infer<ReturnType<typeof createSystemDeptReqSchema>>

export const updateSystemDeptReqSchema = lazySchema(() => defineSchema(createSystemDeptReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IUpdateSystemDeptReqDto' }))

export type IUpdateSystemDeptReqDto = z.infer<ReturnType<typeof updateSystemDeptReqSchema>>

/**
 * 导入系统部门响应传输对象
 */
export const importSystemDeptResSchema = importResultSchema('ImportSystemDeptResDto')

export type ImportSystemDeptResDto = z.infer<ReturnType<typeof importSystemDeptResSchema>>
