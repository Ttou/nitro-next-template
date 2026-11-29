import type { SysOperLogEntity } from '~db/entities/sys-oper-log.entity'
import type { EntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { enumOf } from '~shared/dtos/zod'
import { OperLogBusinessTypeEnumValues } from '~shared/enums'
import { dateTimeField, defineSchema, lazySchema } from '~shared/utils'

/**
 * 系统操作日志
 */
export const sysOperLogEntitySchema = lazySchema(() => ((defineSchema(z.object({
  id: z.string().describe('主键'),
  title: z.string().describe('操作模块'),
  businessType: enumOf(OperLogBusinessTypeEnumValues, '业务类型不正确').describe('业务类型'),
  method: z.string().describe('操作方法'),
  requestMethod: z.string().describe('请求方式'),
  operName: z.string().describe('操作人'),
  operUrl: z.string().describe('请求地址'),
  operIp: z.string().describe('请求IP'),
  location: z.string().describe('请求地点'),
  operParam: z.string().nullish().describe('请求参数'),
  status: z.number().describe('请求状态'),
  errorMsg: z.string().nullish().describe('错误信息'),
  operateTime: dateTimeField('操作时间'),
  costTime: z.number().describe('耗时'),
}), { id: 'SysOperLogEntityDto' })) satisfies EntityDtoSchema<SysOperLogEntity>))

export type SysOperLogEntityDto = z.infer<ReturnType<typeof sysOperLogEntitySchema>>
