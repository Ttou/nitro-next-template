import { defineEntity, p } from '@mikro-orm/core'
import { OperLogBusinessTypeEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 操作日志表 sys_oper_log：记录后台写操作的请求信息与执行结果。
 *
 * 只追加不改写，不继承 BaseEntity，因此没有创建 / 更新人字段。
 */
const SysOperLogEntitySchema = defineEntity({
  name: 'SysOperLogEntity',
  tableName: 'sys_oper_log',
  properties: {
    id: p.string().primary().length(36).onCreate(() => generateId()),
    title: p.string(),
    /** 业务类型：新增 / 修改 / 删除 / 授权 / 导入导出等 */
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
    /** 请求耗时，单位毫秒 */
    costTime: p.integer(),
  },
})

export class SysOperLogEntity extends SysOperLogEntitySchema.class {}

SysOperLogEntitySchema.setClass(SysOperLogEntity)
