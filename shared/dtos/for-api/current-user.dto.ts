import { z } from 'zod'
import { sysDeptEntityExcludeRelationSchema, sysMenuEntityExcludeRelationSchema, sysNoticeEntitySchema, sysRoleEntityExcludeRelationSchema, sysUserEntityNoPasswordSchema } from '~shared/dtos/for-db'
import { emailText, optionalText, passwordText, phoneText, requiredText } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 更新当前用户密码请求体
 */
export const updateCurrentUserPasswordReqSchema = lazySchema(() => defineSchema(z.object({
  oldPassword: requiredText('旧密码不能为空').describe('旧密码'),
  newPassword: passwordText('新密码不能为空').describe('新密码'),
  confirmPassword: requiredText('确认密码不能为空').describe('确认密码'),
}).refine(dto => dto.confirmPassword === dto.newPassword, {
  error: '两次密码不一致',
  path: ['confirmPassword'],
}), { id: 'UpdateCurrentUserPasswordReqDto' }))

export type UpdateCurrentUserPasswordReqDto = z.infer<ReturnType<typeof updateCurrentUserPasswordReqSchema>>

/**
 * 更新当前用户个人信息请求体
 */
export const updateCurrentUserProfileReqSchema = lazySchema(() => defineSchema(z.object({
  nickName: optionalText().describe('昵称'),
  sex: optionalText().describe('性别'),
  phone: phoneText().nullish().transform(value => value ?? undefined).describe('手机号码'),
  email: emailText().nullish().transform(value => value ?? undefined).describe('邮箱'),
  avatar: optionalText().describe('头像'),
}), { id: 'UpdateCurrentUserProfileReqDto' }))

export type UpdateCurrentUserProfileReqDto = z.infer<ReturnType<typeof updateCurrentUserProfileReqSchema>>

/**
 * 校验当前用户密码请求体（锁屏解锁）
 */
export const verifyCurrentUserPasswordReqSchema = lazySchema(() => defineSchema(z.object({
  password: requiredText('密码不能为空').describe('密码'),
}), { id: 'VerifyCurrentUserPasswordReqDto' }))

export type VerifyCurrentUserPasswordReqDto = z.infer<ReturnType<typeof verifyCurrentUserPasswordReqSchema>>

/**
 * 当前用户的角色（含菜单）
 */
const sysRoleEntityWithMenusRelationSchema = lazySchema(() => defineSchema(sysRoleEntityExcludeRelationSchema().extend({
  menus: z.array(sysMenuEntityExcludeRelationSchema()).describe('菜单列表'),
}), { id: 'SysRoleEntityWithMenusRelation' }))

/**
 * 当前用户信息响应传输对象
 */
export const currentUserGetInfoResSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema().extend({
  roles: z.array(sysRoleEntityWithMenusRelationSchema()).describe('角色列表'),
  depts: z.array(sysDeptEntityExcludeRelationSchema()).describe('部门列表'),
}), { id: 'CurrentUserGetInfoResDto' }))

export type CurrentUserGetInfoResDto = z.infer<ReturnType<typeof currentUserGetInfoResSchema>>

/**
 * 当前用户个人信息响应传输对象
 */
export const currentUserGetProfileResSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema(), { id: 'CurrentUserGetProfileResDto' }))

export type CurrentUserGetProfileResDto = z.infer<ReturnType<typeof currentUserGetProfileResSchema>>

/**
 * 当前用户通知公告响应传输对象
 */
export const currentUserFindNoticesResSchema = lazySchema(() => defineSchema(z.object({
  total: z.number().describe('公告总数'),
  data: z.array(sysNoticeEntitySchema()).describe('公告列表'),
}), { id: 'CurrentUserFindNoticesResDto' }))

export type CurrentUserFindNoticesResDto = z.infer<ReturnType<typeof currentUserFindNoticesResSchema>>
