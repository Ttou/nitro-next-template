/**
 * 岗位授权用户的 DTO：已分配 / 未分配用户分页，以及批量分配与取消分配。
 */
import { z } from 'zod'
import { sysPostEntityExcludeRelationSchema, sysUserEntityNoPasswordSchema } from '~shared/dtos/for-db'
import { pageReqSchema, pageResSchema } from '~shared/dtos/page'
import { optionalText, uuid, uuidArray } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

export const findAllocatedUserPageForPostReqSchema = lazySchema(() => defineSchema(pageReqSchema().extend({
  id: uuid('ID格式不正确').describe('岗位ID'),
  userName: optionalText().describe('用户名'),
  nickName: optionalText().describe('昵称'),
}), { id: 'IFindAllocatedUserPageForPostReqDto' }))

export type IFindAllocatedUserPageForPostReqDto = z.infer<ReturnType<typeof findAllocatedUserPageForPostReqSchema>>

export const findUnallocatedUserPageForPostReqSchema = lazySchema(() => defineSchema(findAllocatedUserPageForPostReqSchema(), { id: 'IFindUnallocatedUserPageForPostReqDto' }))

export type IFindUnallocatedUserPageForPostReqDto = z.infer<ReturnType<typeof findUnallocatedUserPageForPostReqSchema>>

export const allocateUserForPostReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('岗位ID'),
  ids: uuidArray('ID格式不正确', 'ID数组不能为空').describe('用户ID数组'),
}), { id: 'IAllocateUserForPostReqDto' }))

export type IAllocateUserForPostReqDto = z.infer<ReturnType<typeof allocateUserForPostReqSchema>>

export const unallocateUserForPostReqSchema = lazySchema(() => defineSchema(allocateUserForPostReqSchema(), { id: 'IUnallocateUserForPostReqDto' }))

export type IUnallocateUserForPostReqDto = z.infer<ReturnType<typeof unallocateUserForPostReqSchema>>

/**
 * 带岗位的用户分页项
 */
export const sysUserEntityWithPostsResSchema = lazySchema(() => defineSchema(sysUserEntityNoPasswordSchema().extend({
  posts: z.array(sysPostEntityExcludeRelationSchema()).describe('岗位列表'),
}), { id: 'ISysUserEntityWithPostsDto' }))

export type ISysUserEntityWithPostsDto = z.infer<ReturnType<typeof sysUserEntityWithPostsResSchema>>

export const findAllocatedUserPageForPostResSchema = lazySchema(() => pageResSchema('IFindAllocatedUserPageForPostResDto', sysUserEntityWithPostsResSchema()))

export type IFindAllocatedUserPageForPostResDto = z.infer<ReturnType<typeof findAllocatedUserPageForPostResSchema>>

export const findUnallocatedUserPageForPostResSchema = lazySchema(() => pageResSchema('IFindUnallocatedUserPageForPostResDto', sysUserEntityWithPostsResSchema()))

export type IFindUnallocatedUserPageForPostResDto = z.infer<ReturnType<typeof findUnallocatedUserPageForPostResSchema>>
