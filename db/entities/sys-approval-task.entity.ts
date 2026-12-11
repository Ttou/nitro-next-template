import type { Opt } from '@mikro-orm/core'
import type { IApprovalTaskStatusEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Index, Property } from '@mikro-orm/decorators/legacy'
import { ApprovalTaskStatusEnum, ApprovalTaskStatusEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批任务表 sys_approval_task：一个实例的一个节点可以有多条任务（多人或签 / 会签）。
 *
 * 待办查询走 (approver_id, status)；`comment` 为审批意见，驳回时必填。
 */
@Entity({ tableName: 'sys_approval_task' })
@Index({
  properties: ['approverId', 'status'],
})
@Index({
  properties: ['instanceId', 'nodeOrder'],
})
export class SysApprovalTaskEntity extends BaseEntity {
  @Property({ type: 'string' })
  instanceId!: string

  @Property({ type: 'integer' })
  nodeOrder!: number

  /** 节点名快照，模板改名不影响已生成的任务 */
  @Property({ type: 'string', length: 64 })
  nodeName!: string

  @Property({ type: 'string' })
  approverId!: string

  @Enum({
    items: () => ApprovalTaskStatusEnumValues,
    default: ApprovalTaskStatusEnum.PENDING,
  })
  status!: Opt<IApprovalTaskStatusEnum>

  /** 审批意见，驳回时必填 */
  @Property({ type: 'string', length: 500, nullable: true })
  comment?: string | null

  @Property({ type: 'datetime', nullable: true })
  actedAt?: Date | null

  /** 转交来源任务（P1） */
  @Property({ type: 'string', nullable: true })
  fromTaskId?: string | null

  /** 委托来源：任务被委托改派前的审批人，为空表示按模板规则直接分配 */
  @Property({ type: 'string', nullable: true })
  originApproverId?: string | null
}
