import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 定时任务表 sys_job：数据库是调度真相来源，Redis 中只保存 BullMQ 排期。
 *
 * 删除为软删除；jobKey 对应内置任务注册表的处理器标识，创建后不可修改。
 */
@Entity({ tableName: 'sys_job' })
export class SysJobEntity extends BaseEntity {
  @Property({ type: 'string' })
  jobName!: string

  /** 任务处理器标识，对应 JobTaskService 中的注册项 */
  @Property({ type: 'string', index: true })
  jobKey!: string

  @Property({ type: 'string' })
  cronExpression!: string

  @Enum({
    items: () => YesOrNoEnumValues,
  })
  isAvailable!: IYesOrNoEnum

  /** 软删除标记 */
  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
    index: true,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null
}
