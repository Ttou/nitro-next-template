import type { Opt } from '@mikro-orm/core'
import type { IApprovalInstanceStatusEnum, IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { IApprovalFormValue, IApprovalTemplateSnapshot } from '../../shared/types/index.ts'
import { Entity, Enum, Index, Property } from '@mikro-orm/decorators/legacy'
import { ApprovalInstanceStatusEnum, ApprovalInstanceStatusEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批实例表 sys_approval_instance：一次发起对应一行，是审批的事实来源。
 *
 * 提交时把模板与节点冻结进 templateSnapshot；节点只由工作流的 apply-decision 推进。
 */
@Entity({ tableName: 'sys_approval_instance' })
@Index({
  properties: ['applicantId', 'status'],
})
@Index({
  properties: ['status', 'currentNodeOrder'],
})
@Index({
  properties: ['applicantId', 'createdAt'],
})
@Index({
  properties: ['status', 'submittedAt'],
})
@Index({
  // 归档清理按「已结束 + 更新时间」扫描
  properties: ['status', 'updatedAt'],
})
export class SysApprovalInstanceEntity extends BaseEntity {
  @Property({ type: 'string', index: true })
  templateId!: string

  /** 提交时的模板 + 节点快照，模板后续修改不影响在途单据 */
  @Property({ type: 'json' })
  templateSnapshot!: IApprovalTemplateSnapshot

  /** 标题，默认「模板名 - 发起人 - 日期」，可在表单内覆盖 */
  @Property({ type: 'string', length: 128 })
  title!: string

  /** 表单值，键为 form_schema 的 key */
  @Property({ type: 'json' })
  formData!: IApprovalFormValue

  /** 驳回后重新提交时指向原实例，便于追溯用 */
  @Property({ type: 'string', nullable: true })
  resubmitFromId?: string | null

  @Property({ type: 'string' })
  applicantId!: string

  /** 发起人所属部门，用于数据权限与「部门主管审批」解析 */
  @Property({ type: 'string', nullable: true })
  applicantDeptId?: string | null

  @Enum({
    items: () => ApprovalInstanceStatusEnumValues,
    default: ApprovalInstanceStatusEnum.PENDING,
  })
  status!: Opt<IApprovalInstanceStatusEnum>

  /** 当前节点序号，实例结束后置空 */
  @Property({ type: 'integer', nullable: true })
  currentNodeOrder?: number | null

  /** 当前节点在流程图中的 ID；旧实例为空，推进时回退按序号顺延 */
  @Property({ type: 'string', nullable: true })
  currentNodeId?: string | null

  @Property({ type: 'datetime' })
  submittedAt!: Date

  @Property({ type: 'datetime', nullable: true })
  finishedAt?: Date | null

  /** 工作流实例 id（等于本实例 id），便于按工作流反查排障 */
  @Property({
    type: 'string',
    length: 255,
    nullable: true,
    unique: true,
  })
  workflowId?: string | null

  /** 冗余工作流状态（running / completed / failed / cancelled），仅列表排障用 */
  @Property({ type: 'string', length: 32, nullable: true })
  workflowStatus?: string | null

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>
}
