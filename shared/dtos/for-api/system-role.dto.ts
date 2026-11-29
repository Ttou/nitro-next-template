import { z } from 'zod'
import { sysDeptEntityExcludeRelationSchema, sysRoleEntityExcludeRelationSchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page.dto'
import { dateText, optionalEnumOf, optionalText, requiredText, uuid } from '~shared/dtos/zod'
import { DataScopeEnum, DataScopeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemRolePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  roleName: optionalText().describe('角色名称'),
  roleKey: optionalText().describe('角色标识'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  beginTime: dateText('开始时间格式不正确').nullish().transform(value => value ?? undefined).describe('开始时间'),
  endTime: dateText('结束时间格式不正确').nullish().transform(value => value ?? undefined).describe('结束时间'),
}), { id: 'FindSystemRolePageReqDto' }))

export type FindSystemRolePageReqDto = z.infer<ReturnType<typeof findSystemRolePageReqSchema>>

/**
 * 系统角色（含自定义数据范围部门）
 */
export const sysRoleEntityWithDeptsRelationSchema = lazySchema(() => defineSchema(sysRoleEntityExcludeRelationSchema().extend({
  depts: z.array(sysDeptEntityExcludeRelationSchema()).describe('自定义数据范围部门列表'),
}), { id: 'SysRoleEntityWithDeptsRelationDto' }))

export type SysRoleEntityWithDeptsRelationDto = z.infer<ReturnType<typeof sysRoleEntityWithDeptsRelationSchema>>

export const findSystemRolePageResSchema = lazySchema(() => pageResSchema('FindSystemRolePageResDto', sysRoleEntityWithDeptsRelationSchema()))

export type FindSystemRolePageResDto = z.infer<ReturnType<typeof findSystemRolePageResSchema>>

export const createSystemRoleReqSchema = lazySchema(() => defineSchema(z.object({
  roleName: requiredText('角色名称不能为空').describe('角色名称'),
  roleKey: requiredText('角色标识不能为空').describe('角色标识'),
  dataScope: optionalEnumOf(DataScopeEnumValues, '数据范围枚举值不正确').default(DataScopeEnum.ALL).describe('数据范围'),
  deptIds: z.array(uuid('部门ID格式不正确')).default([]).describe('自定义数据范围部门ID列表'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  remark: optionalText().describe('备注'),
}), { id: 'CreateSystemRoleReqDto' }))

export type CreateSystemRoleReqDto = z.infer<ReturnType<typeof createSystemRoleReqSchema>>

export const updateSystemRoleReqSchema = lazySchema(() => defineSchema(createSystemRoleReqSchema().extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'UpdateSystemRoleReqDto' }))

export type UpdateSystemRoleReqDto = z.infer<ReturnType<typeof updateSystemRoleReqSchema>>

/**
 * 导入系统角色响应传输对象
 */
export const importSystemRoleResSchema = lazySchema(() => defineSchema(z.object({
  success: z.number().describe('成功数'),
  fail: z.number().describe('失败数'),
  items: z.array(z.string()).describe('导入失败的角色标识列表'),
}), { id: 'ImportSystemRoleResDto' }))

export type ImportSystemRoleResDto = z.infer<ReturnType<typeof importSystemRoleResSchema>>
