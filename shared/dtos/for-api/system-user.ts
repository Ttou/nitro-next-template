/**
 * 系统用户接口的 DTO：分页查询、增删改、重置密码、状态切换与导入结果。
 */
import { z } from 'zod'
import { importResultSchema } from '~shared/dtos/for-api/import-result'
import { sysDeptEntityExcludeRelationSchema, sysPostEntityExcludeRelationSchema, sysRoleEntityExcludeRelationSchema, sysUserEntityNoPasswordSchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { emailText, enumOf, optionalEnumOf, optionalText, passwordText, phoneText, requiredText, uuid } from '~shared/dtos/zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, lazySchema } from '~shared/utils'

export const findSystemUserPageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  userName: optionalText().describe('用户名'),
  nickName: optionalText().describe('昵称'),
  phone: phoneText().nullish().transform(value => value ?? undefined).describe('手机号码'),
  email: emailText().nullish().transform(value => value ?? undefined).describe('邮箱'),
  sex: optionalText().describe('性别'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  deptId: uuid('部门ID格式不正确').optional().describe('部门ID'),
}), { id: 'IFindSystemUserPageReqDto' }))

export type IFindSystemUserPageReqDto = z.infer<ReturnType<typeof findSystemUserPageReqSchema>>

/**
 * 系统用户（含角色 / 部门 / 岗位，不含密码）
 */
export const sysUserEntityWithRelationsNoPasswordSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema().extend({
  roles: z.array(sysRoleEntityExcludeRelationSchema()).describe('角色列表'),
  depts: z.array(sysDeptEntityExcludeRelationSchema()).describe('部门列表'),
  posts: z.array(sysPostEntityExcludeRelationSchema()).describe('岗位列表'),
}), { id: 'ISysUserEntityWithRelationsNoPasswordDto' }))

export type ISysUserEntityWithRelationsNoPasswordDto = z.infer<ReturnType<typeof sysUserEntityWithRelationsNoPasswordSchema>>

export const findSystemUserPageResSchema = lazySchema(() => pageResSchema('IFindSystemUserPageResDto', sysUserEntityWithRelationsNoPasswordSchema()))

export type IFindSystemUserPageResDto = z.infer<ReturnType<typeof findSystemUserPageResSchema>>

export const createSystemUserReqSchema = lazySchema(() => defineSchema(z.object({
  userName: requiredText('用户名不能为空').describe('用户名'),
  nickName: requiredText('昵称不能为空').describe('昵称'),
  password: passwordText().describe('密码'),
  sex: optionalText().describe('性别'),
  phone: phoneText().nullish().transform(value => value ?? undefined).describe('手机号码'),
  email: emailText().nullish().transform(value => value ?? undefined).describe('邮箱'),
  remark: optionalText().describe('备注'),
  isAvailable: optionalEnumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
  roleIds: z.array(uuid('角色ID格式不正确')).default([]).describe('角色ID列表'),
  deptIds: z.array(uuid('部门ID格式不正确')).default([]).describe('部门ID列表'),
  postIds: z.array(uuid('岗位ID格式不正确')).default([]).describe('岗位ID列表'),
}), { id: 'ICreateSystemUserReqDto' }))

export type ICreateSystemUserReqDto = z.infer<ReturnType<typeof createSystemUserReqSchema>>

/**
 * 编辑用户请求体
 *
 * 编辑不修改密码：创建时才做 bcrypt 加密，编辑表单也隐藏了密码字段，
 * 若沿用 create schema，未加密的值会被 service 直接 assign 到实体
 */
export const updateSystemUserReqSchema = lazySchema(() => defineSchema(createSystemUserReqSchema().omit({
  password: true,
}).extend({
  id: uuid('ID格式不正确').describe('ID'),
}), { id: 'IUpdateSystemUserReqDto' }))

export type IUpdateSystemUserReqDto = z.infer<ReturnType<typeof updateSystemUserReqSchema>>

/**
 * 重置用户密码请求体
 *
 * 由管理员发起，不需要旧密码；服务端重新 bcrypt 后写入
 */
export const resetSystemUserPasswordReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('ID'),
  password: passwordText().describe('新密码'),
}), { id: 'IResetSystemUserPasswordReqDto' }))

export type IResetSystemUserPasswordReqDto = z.infer<ReturnType<typeof resetSystemUserPasswordReqSchema>>

/**
 * 启用/禁用用户请求体
 */
export const updateSystemUserAvailableReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('ID'),
  isAvailable: enumOf(YesOrNoEnumValues, '可用状态枚举值不正确').describe('是否可用'),
}), { id: 'IUpdateSystemUserAvailableReqDto' }))

export type IUpdateSystemUserAvailableReqDto = z.infer<ReturnType<typeof updateSystemUserAvailableReqSchema>>

/**
 * 导入系统用户响应传输对象
 */
export const importSystemUserResSchema = importResultSchema('ImportSystemUserResDto')

export type ImportSystemUserResDto = z.infer<ReturnType<typeof importSystemUserResSchema>>
