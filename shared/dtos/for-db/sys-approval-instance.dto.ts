import type { SysApprovalInstanceEntity } from '~db/entities/sys-approval-instance.entity'
import type { SysApprovalLogEntity } from '~db/entities/sys-approval-log.entity'
import type { SysApprovalTaskEntity } from '~db/entities/sys-approval-task.entity'
import type { IApprovalInstanceStatusEnum, IApprovalLogActionEnum, IApprovalTaskStatusEnum, IYesOrNoEnum } from '~shared/enums'
import type { IApprovalFormValue, IApprovalTemplateSnapshot } from '~shared/types'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { ApprovalInstanceStatusEnumValues, ApprovalLogActionEnumValues, ApprovalTaskStatusEnumValues, YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 审批实例
 */
export class SysApprovalInstanceEntityDto extends BaseEntityDto implements EntityDtoInstance<SysApprovalInstanceEntity> {
  @ApiProperty({ description: '模板 ID' })
  templateId!: string

  @ApiProperty({ description: '模板与节点快照', type: Object })
  templateSnapshot!: IApprovalTemplateSnapshot

  @ApiProperty({ description: '标题' })
  title!: string

  @ApiProperty({ description: '表单值', type: Object })
  formData!: IApprovalFormValue

  @ApiProperty({ description: '驳回后重新提交的来源实例 ID', type: String, nullable: true })
  resubmitFromId!: string | null

  @ApiProperty({ description: '发起人 ID' })
  applicantId!: string

  @ApiProperty({ description: '发起人部门 ID', type: String, nullable: true })
  applicantDeptId!: string | null

  @ApiProperty({ description: '实例状态', enum: ApprovalInstanceStatusEnumValues })
  status!: IApprovalInstanceStatusEnum

  @ApiProperty({ description: '当前节点序号', type: Number, nullable: true })
  currentNodeOrder!: number | null

  @ApiProperty({ description: '提交时间' })
  submittedAt!: Date

  @ApiProperty({ description: '结束时间', type: Date, nullable: true })
  finishedAt!: Date | null

  @ApiProperty({ description: '工作流实例 ID', type: String, nullable: true })
  workflowId!: string | null

  @ApiProperty({ description: '工作流状态', type: String, nullable: true })
  workflowStatus!: string | null

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum
}

/**
 * 审批任务
 */
export class SysApprovalTaskEntityDto extends BaseEntityDto implements EntityDtoInstance<SysApprovalTaskEntity> {
  @ApiProperty({ description: '实例 ID' })
  instanceId!: string

  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '审批人 ID' })
  approverId!: string

  @ApiProperty({ description: '任务状态', enum: ApprovalTaskStatusEnumValues })
  status!: IApprovalTaskStatusEnum

  @ApiProperty({ description: '审批意见', type: String, nullable: true })
  comment!: string | null

  @ApiProperty({ description: '处理时间', type: Date, nullable: true })
  actedAt!: Date | null

  @ApiProperty({ description: '转交来源任务 ID', type: String, nullable: true })
  fromTaskId!: string | null

  @ApiProperty({ description: '委托来源审批人 ID（被委托改派前的审批人）', type: String, nullable: true })
  originApproverId!: string | null

  @ApiProperty({ description: '转交 / 改派来源审批人 ID', type: String, nullable: true })
  transferFromId!: string | null

  @ApiProperty({ description: '是否加签任务', enum: YesOrNoEnumMap })
  isAddedSigner!: IYesOrNoEnum

  @ApiProperty({ description: '加签操作人 ID', type: String, nullable: true })
  addedByUserId!: string | null
}

/**
 * 审批流转日志（只追加，没有更新字段，因此不继承 BaseEntityDto）
 */
export class SysApprovalLogEntityDto implements EntityDtoInstance<SysApprovalLogEntity> {
  @ApiProperty({ description: '主键' })
  id!: string

  @ApiProperty({ description: '实例 ID' })
  instanceId!: string

  @ApiProperty({ description: '任务 ID', type: String, nullable: true })
  taskId!: string | null

  @ApiProperty({ description: '操作人 ID' })
  operatorId!: string

  @ApiProperty({ description: '动作', enum: ApprovalLogActionEnumValues })
  action!: IApprovalLogActionEnum

  @ApiProperty({ description: '详情', type: Object, nullable: true })
  detail!: Record<string, unknown> | null

  @ApiProperty({ description: '创建时间' })
  createdAt!: Date
}
