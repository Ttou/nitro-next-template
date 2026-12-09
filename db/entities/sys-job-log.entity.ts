import { defineEntity, p } from '@mikro-orm/core'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 定时任务执行日志表 sys_job_log：记录每次自动调度或手动触发的执行结果。
 *
 * 只追加不改写，因此不继承 BaseEntity；jobId 建索引便于按任务排查。
 */
const SysJobLogEntitySchema = defineEntity({
  name: 'SysJobLogEntity',
  tableName: 'sys_job_log',
  properties: {
    id: p.string().primary().length(36).onCreate(() => generateId()),
    jobId: p.string().index(),
    jobName: p.string(),
    jobKey: p.string(),
    triggerType: p.enum(JobTriggerTypeEnumValues),
    status: p.enum(JobRunStatusEnumValues),
    /** 执行结果摘要（JSON 文本），成功时写入 */
    message: p.text().nullable(),
    /** 失败堆栈，失败时写入 */
    errorMsg: p.text().nullable(),
    /** 手动触发时的操作人，自动调度为空 */
    triggerBy: p.string().nullable(),
    startedAt: p.datetime().index(),
    endedAt: p.datetime().nullable(),
    /** 耗时（毫秒） */
    costTime: p.integer(),
  },
})

export class SysJobLogEntity extends SysJobLogEntitySchema.class {}

SysJobLogEntitySchema.setClass(SysJobLogEntity)
