import { defineEntity, p } from '@mikro-orm/core'
import { OperLogBusinessTypeEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'

const SysOperLogEntitySchema = defineEntity({
  name: 'SysOperLogEntity',
  tableName: 'sys_oper_log',
  properties: {
    id: p.string().primary().length(36).onCreate(() => generateId()),
    title: p.string(),
    businessType: p.enum(OperLogBusinessTypeEnumValues),
    method: p.string(),
    requestMethod: p.string(),
    operName: p.string(),
    operUrl: p.string(),
    operIp: p.string(),
    location: p.string(),
    operParam: p.text().nullable(),
    status: p.integer(),
    errorMsg: p.text().nullable(),
    operateTime: p.datetime(),
    costTime: p.integer(),
  },
})

export class SysOperLogEntity extends SysOperLogEntitySchema.class {}

SysOperLogEntitySchema.setClass(SysOperLogEntity)
