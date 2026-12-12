import type { Opt } from '@mikro-orm/core'
import type { IApprovalLogActionEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy'
import { ApprovalLogActionEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'

/**
 * 审批流转日志表 sys_approval_log：每次提交 / 同意 / 驳回 / 撤回 / 转交追加一条。
 *
 * 只追加不改写，因此不继承 BaseEntity；详情以 JSON 存动作附带的上下文。
 */
@Entity({ tableName: 'sys_approval_log' })
@Index({
  properties: ['instanceId', 'createdAt'],
})
@Index({
  properties: ['taskId'],
})
export class SysApprovalLogEntity {
  @PrimaryKey({
    type: 'string',
    length: 36,
    onCreate: () => generateId(),
  })
  id!: string

  @Property({ type: 'string' })
  instanceId!: string

  /** 关联的审批任务，提交 / 撤回等动作没有任务 */
  @Property({ type: 'string', nullable: true })
  taskId?: string | null

  /** 操作人用户 ID */
  @Property({ type: 'string' })
  operatorId!: string

  @Enum({
    items: () => ApprovalLogActionEnumValues,
  })
  action!: IApprovalLogActionEnum

  /** 动作附带的详情：节点序号、审批意见、审批人快照等 */
  @Property({ type: 'json', nullable: true })
  detail?: Record<string, unknown> | null

  @Property({
    type: 'datetime',
    onCreate: () => new Date(),
  })
  createdAt!: Opt<Date>
}
