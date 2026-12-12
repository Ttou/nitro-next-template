import type { Opt } from '@mikro-orm/core'
import type { IApprovalApproverTypeEnum, IApprovalMultiModeEnum, IYesOrNoEnum } from '../../shared/enums/index.ts'
import type { IApprovalNodeCondition } from '../../shared/types/index.ts'
import { Entity, Enum, Property, Unique } from '@mikro-orm/decorators/legacy'
import {
  ApprovalApproverTypeEnumValues,
  ApprovalMultiModeEnum,
  ApprovalMultiModeEnumValues,
  YesOrNoEnum,
  YesOrNoEnumValues,
} from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 审批模板节点表 sys_approval_template_node：同一模板下 nodeOrder 从 1 递增且唯一。
 *
 * 审批人按 approverType 在提交时解析成具体任务；本表只存规则，不存解析结果。
 */
@Entity({ tableName: 'sys_approval_template_node' })
@Unique({
  properties: ['templateId', 'nodeOrder'],
})
export class SysApprovalTemplateNodeEntity extends BaseEntity {
  @Property({ type: 'string', index: true })
  templateId!: string

  /** 节点序号，从 1 递增 */
  @Property({ type: 'integer' })
  nodeOrder!: number

  /** 节点名，如「部门主管审批」 */
  @Property({ type: 'string', length: 64 })
  nodeName!: string

  @Enum({
    items: () => ApprovalApproverTypeEnumValues,
  })
  approverType!: IApprovalApproverTypeEnum

  /** USER 存用户 ID 数组，ROLE 存角色 ID 数组；DEPT_LEADER / SELF_SELECT 为空 */
  @Property({ type: 'json' })
  approverValues!: string[]

  @Enum({
    items: () => ApprovalMultiModeEnumValues,
    default: ApprovalMultiModeEnum.ANY,
  })
  multiMode!: Opt<IApprovalMultiModeEnum>

  /** 节点条件：满足才执行该节点，为空表示无条件；值在提交时按表单求值 */
  @Property({ type: 'json', nullable: true })
  condition?: IApprovalNodeCondition | null

  /** 是否允许转交；历史上该配置未生效，默认放开以保持兼容 */
  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.YES,
  })
  allowTransfer!: Opt<IYesOrNoEnum>
}
