import { defineEntity, p } from '@mikro-orm/core'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 登录日志表 sys_login_log：记录每次登录的账号、来源与结果。
 *
 * 只追加不改写，不继承 BaseEntity，因此没有创建 / 更新人字段。
 */
const SysLoginLogEntitySchema = defineEntity({
  name: 'SysLoginLogEntity',
  tableName: 'sys_login_log',
  properties: {
    // 与原来 `type: 'uuid'` 一致：MySQL 里是 varchar(36)
    id: p.string().primary().length(36).onCreate(() => generateId()),
    ip: p.string(),
    location: p.string(),
    userName: p.string(),
    /** 原始 User-Agent 字符串，解析后的结构化结果由 DTO 生成 */
    userAgent: p.text(),
    token: p.string().nullable(),
    status: p.integer(),
    errorMsg: p.text().nullable(),
    operateTime: p.datetime(),
    /** 请求耗时，单位毫秒 */
    costTime: p.integer(),
  },
})

export class SysLoginLogEntity extends SysLoginLogEntitySchema.class {}

SysLoginLogEntitySchema.setClass(SysLoginLogEntity)
