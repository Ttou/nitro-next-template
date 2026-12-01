/**
 * 当前用户接口的 DTO：个人信息、密码、角色菜单、通知公告与收件箱。
 */
import { z } from 'zod'
import { sysDeptEntityExcludeRelationSchema, sysMenuEntityExcludeRelationSchema, sysNoticeEntitySchema, sysRoleEntityExcludeRelationSchema, sysUserEntityNoPasswordSchema } from '~shared/dtos/for-db'
import { pageReqSchema } from '~shared/dtos/page.dto'
import { emailText, optionalEnumOf, optionalText, passwordText, phoneText, requiredText, uuid } from '~shared/dtos/zod'
import { NoticeTypeEnumValues } from '~shared/enums'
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
  passwordExpired: z.boolean().describe('密码是否已过期，需先修改密码'),
}), { id: 'CurrentUserGetInfoResDto' }))

export type CurrentUserGetInfoResDto = z.infer<ReturnType<typeof currentUserGetInfoResSchema>>

/**
 * 当前用户个人信息响应传输对象
 */
export const currentUserGetProfileResSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema(), { id: 'CurrentUserGetProfileResDto' }))

export type CurrentUserGetProfileResDto = z.infer<ReturnType<typeof currentUserGetProfileResSchema>>

/**
 * 当前用户可见的公告（含已读状态）
 */
export const currentUserNoticeItemSchema = lazySchema(() => defineSchema(sysNoticeEntitySchema().extend({
  isRead: z.boolean().describe('当前用户是否已读'),
}), { id: 'CurrentUserNoticeItemDto' }))

export type CurrentUserNoticeItemDto = z.infer<ReturnType<typeof currentUserNoticeItemSchema>>

/**
 * 头部通知角标响应传输对象
 */
export const currentUserFindNoticesResSchema = lazySchema(() => defineSchema(z.object({
  total: z.number().describe('公告总数'),
  unreadTotal: z.number().describe('未读公告数'),
  data: z.array(currentUserNoticeItemSchema()).describe('公告列表'),
}), { id: 'CurrentUserFindNoticesResDto' }))

export type CurrentUserFindNoticesResDto = z.infer<ReturnType<typeof currentUserFindNoticesResSchema>>

/**
 * 收件箱分页请求
 */
export const findCurrentUserNoticePageReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  noticeTitle: optionalText().describe('公告标题'),
  noticeType: optionalEnumOf(NoticeTypeEnumValues, '公告类型枚举值不正确').describe('公告类型'),
  isRead: z.boolean().optional().describe('是否已读'),
}), { id: 'FindCurrentUserNoticePageReqDto' }))

export type FindCurrentUserNoticePageReqDto = z.infer<ReturnType<typeof findCurrentUserNoticePageReqSchema>>

/**
 * 收件箱分页响应
 */
export const findCurrentUserNoticePageResSchema = lazySchema(() => defineSchema(z.object({
  page: z.number().describe('页码'),
  pageSize: z.number().describe('页长'),
  total: z.number().describe('总数'),
  unreadTotal: z.number().describe('未读公告数'),
  data: z.array(currentUserNoticeItemSchema()).describe('公告列表'),
}), { id: 'FindCurrentUserNoticePageResDto' }))

export type FindCurrentUserNoticePageResDto = z.infer<ReturnType<typeof findCurrentUserNoticePageResSchema>>

/**
 * 标记通知已读请求
 */
export const readCurrentUserNoticesReqSchema = lazySchema(() => defineSchema(z.object({
  ids: z.array(uuid('通知ID格式不正确')).default([]).describe('通知ID列表'),
  all: z.boolean().default(false).describe('是否标记全部已读'),
}).refine(value => value.all || value.ids.length > 0, {
  error: '请选择要标记的通知',
  path: ['ids'],
}), { id: 'ReadCurrentUserNoticesReqDto' }))

export type ReadCurrentUserNoticesReqDto = z.infer<ReturnType<typeof readCurrentUserNoticesReqSchema>>

/**
 * 标记通知已读响应
 */
export const readCurrentUserNoticesResSchema = lazySchema(() => defineSchema(z.object({
  unreadTotal: z.number().describe('未读公告数'),
}), { id: 'ReadCurrentUserNoticesResDto' }))

export type ReadCurrentUserNoticesResDto = z.infer<ReturnType<typeof readCurrentUserNoticesResSchema>>
