import { defineEntity, p } from '@mikro-orm/core'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 定时任务表 sys_job：数据库是调度真相来源，Redis 中只保存 BullMQ 排期。
 *
 * 删除为软删除；jobKey 对应内置任务注册表的处理器标识，创建后不可修改。
 */
const SysJobEntitySchema = defineEntity({
  name: 'SysJobEntity',
  tableName: 'sys_job',
  extends: BaseEntity,
  properties: {
    jobName: p.string(),
    /** 任务处理器标识，对应 JobTaskService 中的注册项 */
    jobKey: p.string().index(),
    cronExpression: p.string(),
    isAvailable: p.enum(YesOrNoEnumValues),
    /** 软删除标记 */
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO).index(),
    remark: p.string().nullable(),
  },
})

export class SysJobEntity extends SysJobEntitySchema.class {}

SysJobEntitySchema.setClass(SysJobEntity)
