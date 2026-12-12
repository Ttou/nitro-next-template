import type { Opt } from '@mikro-orm/core'
import type { IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Index, Property } from '@mikro-orm/decorators/legacy'
import { YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批抄送表 sys_approval_cc：发起时按模板的抄送人展开，一人一行。
 *
 * 抄送只做知会，不影响审批流转；抄送人打开详情即视为已读。
 */
@Entity({ tableName: 'sys_approval_cc' })
@Index({
  properties: ['userId', 'isRead'],
})
@Index({
  properties: ['instanceId'],
})
@Index({
  properties: ['instanceId', 'userId'],
})
export class SysApprovalCcEntity extends BaseEntity {
  @Property({ type: 'string' })
  instanceId!: string

  /** 抄送人用户 ID */
  @Property({ type: 'string' })
  userId!: string

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isRead!: Opt<IYesOrNoEnum>
}
