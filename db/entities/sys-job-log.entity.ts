import type { IJobRunStatusEnum, IJobTriggerTypeEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, PrimaryKey, Property } from '@mikro-orm/decorators/legacy'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 定时任务执行日志表 sys_job_log：记录每次自动调度或手动触发的执行结果。
 *
 * 只追加不改写，因此不继承 BaseEntity；jobId 建索引便于按任务排查。
 */
@Entity({ tableName: 'sys_job_log' })
export class SysJobLogEntity {
  @PrimaryKey({
    type: 'string',
    length: 36,
    onCreate: () => generateId(),
  })
  id!: string

  @Property({ type: 'string', index: true })
  jobId!: string

  @Property({ type: 'string' })
  jobName!: string

  @Property({ type: 'string' })
  jobKey!: string

  @Enum({
    items: () => JobTriggerTypeEnumValues,
  })
  triggerType!: IJobTriggerTypeEnum

  @Enum({
    items: () => JobRunStatusEnumValues,
  })
  status!: IJobRunStatusEnum

  /** 执行结果摘要（JSON 文本），成功时写入 */
  @Property({ type: 'text', nullable: true })
  message?: string | null

  /** 失败堆栈，失败时写入 */
  @Property({ type: 'text', nullable: true })
  errorMsg?: string | null

  /** 手动触发时的操作人，自动调度为空 */
  @Property({ type: 'string', nullable: true })
  triggerBy?: string | null

  @Property({ type: 'datetime', index: true })
  startedAt!: Date

  @Property({ type: 'datetime', nullable: true })
  endedAt?: Date | null

  /** 耗时（毫秒） */
  @Property({ type: 'integer' })
  costTime!: number
}
