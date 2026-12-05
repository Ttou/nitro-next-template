import type { SysLoginLog } from '~db/schema'
import type { IEntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { dateTimeField, defineSchema, lazySchema } from '~shared/utils'

/**
 * 用户代理解析结果
 */
export const userAgentSerSchema = lazySchema(() => defineSchema(z.object({
  browserName: z.string().optional().describe('浏览器名称'),
  browserVersion: z.string().optional().describe('浏览器版本'),
  browserMajor: z.string().optional().describe('浏览器主版本号'),
  browserType: z.string().optional().describe('浏览器类型'),
  cpuArchitecture: z.string().optional().describe('CPU 架构'),
  deviceType: z.string().optional().describe('设备类型'),
  deviceModel: z.string().optional().describe('设备型号'),
  deviceVendor: z.string().optional().describe('设备供应商'),
  engineName: z.string().optional().describe('浏览器引擎名称'),
  engineVersion: z.string().optional().describe('浏览器引擎版本'),
  osName: z.string().optional().describe('操作系统名称'),
  osVersion: z.string().optional().describe('操作系统版本'),
}), { id: 'IUserAgentSerDto' }))

export type IUserAgentSerDto = z.infer<ReturnType<typeof userAgentSerSchema>>

/**
 * 系统登录日志
 */
export const sysLoginLogEntitySchema = lazySchema(() => ((defineSchema(z.object({
  id: z.string().describe('主键'),
  ip: z.string().describe('IP地址'),
  location: z.string().describe('位置'),
  userName: z.string().describe('用户账号'),
  userAgent: z.string().describe('用户代理'),
  userAgentParsed: userAgentSerSchema().describe('用户代理解析'),
  status: z.number().describe('请求状态'),
  errorMsg: z.string().nullish().describe('错误信息'),
  operateTime: dateTimeField('操作时间'),
  costTime: z.number().describe('耗时'),
}), { id: 'ISysLoginLogEntityDto' })) satisfies IEntityDtoSchema<SysLoginLog>))

export type ISysLoginLogEntityDto = z.infer<ReturnType<typeof sysLoginLogEntitySchema>>
