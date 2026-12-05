/**
 * 角色菜单授权接口的 DTO：分配菜单与查询已分配菜单。
 */
import { z } from 'zod'
import { uuid, uuidArray } from '~shared/dtos/zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 为角色分配菜单请求：以 menuIds 全量覆盖该角色已有授权
 */
export const assignMenuForRoleReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('角色ID'),
  menuIds: uuidArray('ID格式不正确', 'ID数组不能为空').describe('菜单ID数组'),
}), { id: 'IAssignMenuForRoleReqDto' }))

export type IAssignMenuForRoleReqDto = z.infer<ReturnType<typeof assignMenuForRoleReqSchema>>

/**
 * 查询角色已分配菜单请求
 */
export const findAssignedMenuForRoleReqSchema = lazySchema(() => defineSchema(z.object({
  id: uuid('ID格式不正确').describe('角色ID'),
}), { id: 'IFindAssignedMenuForRoleReqDto' }))

export type IFindAssignedMenuForRoleReqDto = z.infer<ReturnType<typeof findAssignedMenuForRoleReqSchema>>
