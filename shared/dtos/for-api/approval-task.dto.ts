import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'
import { PageReqDto, PageResDto } from '../page.dto'

/**
 * 同意审批请求
 */
export class ApproveApprovalTaskReqDto {
  @ApiPropertyOptional({ description: '审批意见' })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '审批意见不能超过 500 字' })
  comment?: string
}

/**
 * 驳回审批请求：意见必填
 */
export class RejectApprovalTaskReqDto {
  @ApiProperty({ description: '驳回意见' })
  @IsString()
  @IsNotEmpty({ message: '驳回意见不能为空' })
  @MaxLength(500, { message: '驳回意见不能超过 500 字' })
  comment!: string
}

/**
 * 转交候选人：审批人无法访问用户管理接口，这里只暴露昵称与 ID
 */
export class ApprovalTransferCandidateDto {
  @ApiProperty({ description: '用户 ID' })
  id!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string
}

/**
 * 转交审批请求：把当前待办改派给其他审批人，节点与实例状态不变
 */
export class TransferApprovalTaskReqDto {
  @ApiProperty({ description: '转交对象用户 ID' })
  @IsUUID('7', { message: '转交对象 ID 格式不正确' })
  targetUserId!: string

  @ApiPropertyOptional({ description: '转交说明' })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '转交说明不能超过 500 字' })
  comment?: string
}

/**
 * 加签请求：给当前节点追加会签人
 */
export class AddApprovalTaskSignerReqDto {
  @ApiProperty({
    description: '加签审批人用户 ID',
    type: 'array',
    items: {
      type: 'string',
    },
  })
  @IsArray({ message: '加签审批人必须是数组' })
  @ArrayMinSize(1, { message: '请至少选择一位加签审批人' })
  @IsUUID('7', { each: true, message: '加签审批人 ID 格式不正确' })
  approverIds!: string[]

  @ApiPropertyOptional({ description: '加签说明' })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '加签说明不能超过 500 字' })
  comment?: string
}

/**
 * 批量同意：单次最多 50 条，逐条处理并返回失败明细
 */
export class BatchApproveApprovalTaskReqDto {
  @ApiProperty({
    description: '任务 ID 列表',
    type: 'array',
    items: { type: 'string' },
  })
  @IsArray({ message: '任务 ID 必须是数组' })
  @ArrayMinSize(1, { message: '请至少选择一条任务' })
  @ArrayMaxSize(50, { message: '单次最多处理 50 条任务' })
  @IsUUID('7', { each: true, message: '任务 ID 格式不正确' })
  taskIds!: string[]

  @ApiPropertyOptional({ description: '审批意见' })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '审批意见不能超过 500 字' })
  comment?: string
}

export class BatchApproveApprovalTaskItemDto {
  @ApiProperty({ description: '任务 ID' })
  taskId!: string

  @ApiProperty({ description: '是否成功' })
  success!: boolean

  @ApiPropertyOptional({ description: '失败原因' })
  message?: string
}

export class BatchApproveApprovalTaskResDto {
  @ApiProperty({ description: '成功数量' })
  success!: number

  @ApiProperty({ description: '失败数量' })
  fail!: number

  @ApiProperty({
    description: '处理明细',
    type: () => [BatchApproveApprovalTaskItemDto],
  })
  items!: BatchApproveApprovalTaskItemDto[]
}

/**
 * 审批人候选查询：按账号或昵称模糊搜索，服务端固定返回上限
 */
export class ApprovalCandidateQueryReqDto {
  @ApiPropertyOptional({ description: '账号或昵称关键字' })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: '搜索关键字不能超过 64 个字符' })
  keyword?: string
}

/**
 * 管理员待办分页查询：按标题与审批人可用状态过滤
 */
export class FindApprovalPendingPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '审批标题' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: '是否只看审批人不可用的待办' })
  @IsOptional()
  @IsBoolean()
  onlyUnavailable?: boolean
}

/**
 * 管理员待办列表项：待办任务 + 实例摘要 + 审批人状态
 */
export class ApprovalPendingTaskItemDto {
  @ApiProperty({ description: '任务 ID' })
  taskId!: string

  @ApiProperty({ description: '实例 ID' })
  instanceId!: string

  @ApiProperty({ description: '审批标题' })
  title!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '审批人 ID' })
  approverId!: string

  @ApiProperty({ description: '审批人名称' })
  approverName!: string

  @ApiProperty({ description: '审批人是否可用' })
  approverAvailable!: boolean

  @ApiProperty({ description: '提交时间', type: Date })
  submittedAt!: Date

  @ApiProperty({ description: '待办生成时间', type: Date })
  taskCreatedAt!: Date
}

export class FindApprovalPendingPageResDto extends PageResDto<ApprovalPendingTaskItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalPendingTaskItemDto],
  })
  override data: ApprovalPendingTaskItemDto[] = []
}
