import { z } from 'zod'
import { dateTimeField, defineSchema, lazySchema } from '~shared/utils'

/**
 * 仪表盘统计概览
 *
 * 用户 / 角色 / 部门 / 岗位 / 文件数量、在线用户数与今日登录、操作次数
 */
export const findDashboardSummaryResSchema = lazySchema(() => defineSchema(z.object({
  totals: z.object({
    users: z.number().int().describe('用户数'),
    roles: z.number().int().describe('角色数'),
    depts: z.number().int().describe('部门数'),
    posts: z.number().int().describe('岗位数'),
    storageFiles: z.number().int().describe('文件数'),
    onlineUsers: z.number().int().describe('在线用户数'),
    todayLogins: z.number().int().describe('今日登录次数'),
    todayOpers: z.number().int().describe('今日操作次数'),
  }).describe('统计概览'),
  recentLogins: z.array(z.object({
    id: z.string().describe('主键'),
    userName: z.string().describe('用户账号'),
    ip: z.string().describe('IP地址'),
    location: z.string().describe('登录地点'),
    status: z.number().int().describe('登录状态'),
    operateTime: dateTimeField('登录时间'),
  })).describe('最近登录记录'),
}), { id: 'IFindDashboardSummaryResDto' }))

export type IFindDashboardSummaryResDto = z.infer<ReturnType<typeof findDashboardSummaryResSchema>>
