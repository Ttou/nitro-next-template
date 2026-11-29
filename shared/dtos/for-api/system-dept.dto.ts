import { z } from 'zod'
import { optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemDeptListReqSchema = lazySchema(() => defineSchema(z.object({
  deptName: optionalText().describe('部门名称'),
  deptKey: optionalText().describe('部门标识'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
}), { id: 'FindSystemDeptListReqDto' }))

export type FindSystemDeptListReqDto = z.infer<ReturnType<typeof findSystemDeptListReqSchema>>

export const createSystemDeptReqSchema = lazySchema(() => defineSchema(z.object({
  parentId: uuid('父部门ID格式不正确').nullish().transform(value => value ?? undefined).describe('父部门ID'),
  deptName: requiredText('部门名称不能为空').describe('部门名称'),
  deptKey: requiredText('部门标识不能为空').describe('部门标识'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('可用状态'),
  remark: optionalText().describe('备注'),
}), { id: 'CreateSystemDeptReqDto' }))

export type CreateSystemDeptReqDto = z.infer<ReturnType<typeof createSystemDeptReqSchema>>

export const updateSystemDeptReqSchema = lazySchema(() => defineSchema(createSystemDeptReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'UpdateSystemDeptReqDto' }))

export type UpdateSystemDeptReqDto = z.infer<ReturnType<typeof updateSystemDeptReqSchema>>

/**
 * 导入系统部门响应传输对象
 */
export const importSystemDeptResSchema = lazySchema(() => defineSchema(z.object({
  success: z.number().describe('成功数'),
  fail: z.number().describe('失败数'),
  items: z.array(z.string()).describe('导入失败的部门标识列表'),
}), { id: 'ImportSystemDeptResDto' }))

export type ImportSystemDeptResDto = z.infer<ReturnType<typeof importSystemDeptResSchema>>
