/**
 * 角色授权用户的 DTO：已分配 / 未分配用户分页，以及批量分配与取消分配。
 */
import { z } from 'zod'
import { sysRoleEntityExcludeRelationSchema, sysUserEntityNoPasswordSchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { optionalText, uuid, uuidArray } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

export const findAllocatedUserPageForRoleReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  id: uuid('ID格式不正确').describe('角色ID'),
  userName: optionalText().describe('用户名'),
  nickName: optionalText().describe('昵称'),
}), { id: 'IFindAllocatedUserPageForRoleReqDto' }))

export type IFindAllocatedUserPageForRoleReqDto = z.infer<ReturnType<typeof findAllocatedUserPageForRoleReqSchema>>

export const findUnallocatedUserPageForRoleReqSchema = lazySchema(() => defineSchema(findAllocatedUserPageForRoleReqSchema(), { id: 'IFindUnallocatedUserPageForRoleReqDto' }))

export type IFindUnallocatedUserPageForRoleReqDto = z.infer<ReturnType<typeof findUnallocatedUserPageForRoleReqSchema>>

export const allocateUserForRoleReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('角色ID'),
  ids: uuidArray('ID格式不正确', 'ID数组不能为空').describe('用户ID数组'),
}), { id: 'IAllocateUserForRoleReqDto' }))

export type IAllocateUserForRoleReqDto = z.infer<ReturnType<typeof allocateUserForRoleReqSchema>>

export const unallocateUserForRoleReqSchema = lazySchema(() => defineSchema(allocateUserForRoleReqSchema(), { id: 'IUnallocateUserForRoleReqDto' }))

export type IUnallocateUserForRoleReqDto = z.infer<ReturnType<typeof unallocateUserForRoleReqSchema>>

/**
 * 带角色的用户分页项
 */
export const sysUserEntityWithRolesResSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema().extend({
  roles: z.array(sysRoleEntityExcludeRelationSchema()).describe('角色列表'),
}), { id: 'ISysUserEntityWithRolesDto' }))

export type ISysUserEntityWithRolesDto = z.infer<ReturnType<typeof sysUserEntityWithRolesResSchema>>

export const findAllocatedUserPageForRoleResSchema = lazySchema(() => pageResSchema('IFindAllocatedUserPageForRoleResDto', sysUserEntityWithRolesResSchema()))

export type IFindAllocatedUserPageForRoleResDto = z.infer<ReturnType<typeof findAllocatedUserPageForRoleResSchema>>

export const findUnallocatedUserPageForRoleResSchema = lazySchema(() => pageResSchema('IFindUnallocatedUserPageForRoleResDto', sysUserEntityWithRolesResSchema()))

export type IFindUnallocatedUserPageForRoleResDto = z.infer<ReturnType<typeof findUnallocatedUserPageForRoleResSchema>>
