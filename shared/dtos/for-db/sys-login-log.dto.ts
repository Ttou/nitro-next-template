import type { SysLoginLogEntity } from '~db/entities/sys-login-log.entity'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { flattenObject, toCamelCaseKeys } from 'es-toolkit'
import { UAParser } from 'ua-parser-js'

/**
 * 用户代理解析结果
 */
export class UserAgentSerDto {
  @ApiProperty({ description: '浏览器名称', required: false })
  browserName?: string

  @ApiProperty({ description: '浏览器版本', required: false })
  browserVersion?: string

  @ApiProperty({ description: '浏览器主版本号', required: false })
  browserMajor?: string

  @ApiProperty({ description: '浏览器类型', required: false })
  browserType?: string

  @ApiProperty({ description: 'CPU 架构', required: false })
  cpuArchitecture?: string

  @ApiProperty({ description: '设备类型', required: false })
  deviceType?: string

  @ApiProperty({ description: '设备型号', required: false })
  deviceModel?: string

  @ApiProperty({ description: '设备供应商', required: false })
  deviceVendor?: string

  @ApiProperty({ description: '浏览器引擎名称', required: false })
  engineName?: string

  @ApiProperty({ description: '浏览器引擎版本', required: false })
  engineVersion?: string

  @ApiProperty({ description: '操作系统名称', required: false })
  osName?: string

  @ApiProperty({ description: '操作系统版本', required: false })
  osVersion?: string
}

/**
 * 解析用户代理
 */
export function parseUserAgent(userAgent: string): UserAgentSerDto {
  // ua 是原始字符串，不需要展开
  const { ua, ...rest } = UAParser(userAgent)
  return toCamelCaseKeys(flattenObject(rest as Record<string, unknown>)) as UserAgentSerDto
}

/**
 * 系统登录日志
 */
export class SysLoginLogEntityDto implements EntityDtoInstance<SysLoginLogEntity> {
  @ApiProperty({ description: '主键' })
  id!: string

  @ApiProperty({ description: 'IP地址' })
  ip!: string

  @ApiProperty({ description: '位置' })
  location!: string

  @ApiProperty({ description: '用户账号' })
  userName!: string

  @ApiProperty({ description: '用户代理' })
  userAgent!: string

  @ApiProperty({ description: '用户代理解析', type: UserAgentSerDto })
  userAgentParsed!: UserAgentSerDto

  @ApiProperty({ description: '密钥', type: String, nullable: true })
  token!: string | null

  @ApiProperty({ description: '请求状态', type: Number })
  status!: number

  @ApiProperty({ description: '错误信息', type: String, nullable: true })
  errorMsg!: string | null

  @ApiProperty({ description: '操作时间' })
  operateTime!: Date

  @ApiProperty({ description: '耗时', type: Number })
  costTime!: number
}
