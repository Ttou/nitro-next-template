import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Index, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批委托表 sys_approval_delegation：委托人在生效期内把新产生的待办交给代理人处理。
 *
 * 同一委托人的启用规则不允许时间重叠；委托只影响生效后新生成的任务，
 * 已有待办可通过「转交」处理。
 */
@Entity({ tableName: 'sys_approval_delegation' })
@Index({
  properties: ['delegatorId', 'isAvailable'],
})
export class SysApprovalDelegationEntity extends BaseEntity {
  /** 委托人用户 ID */
  @Property({ type: 'string' })
  delegatorId!: string

  /** 代理人用户 ID */
  @Property({ type: 'string' })
  delegateId!: string

  /** 委托生效开始时间 */
  @Property({ type: 'datetime' })
  beginTime!: Date

  /** 委托生效结束时间 */
  @Property({ type: 'datetime' })
  endTime!: Date

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.YES,
  })
  isAvailable!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', length: 200, nullable: true })
  remark?: string | null
}
