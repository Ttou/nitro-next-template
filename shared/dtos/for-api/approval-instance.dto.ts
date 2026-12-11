import type { IApprovalInstanceStatusEnum, IYesOrNoEnum } from '~shared/enums'
import type { IApprovalFormValue } from '~shared/types'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { ArrayMinSize, IsArray, IsDateString, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, IsUUID, MaxLength, Min, ValidateNested } from 'class-validator'
import { SysApprovalInstanceEntityDto, SysApprovalLogEntityDto, SysApprovalTaskEntityDto, SysApprovalTemplateEntityDto } from '~shared/dtos/for-db'
import { ApprovalInstanceStatusEnumValues, YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 发起人自选节点：节点序号 + 申请人选择的审批人
 */
export class ApprovalNodeApproverReqDto {
  @ApiProperty({ description: '节点序号' })
  @IsInt({ message: '节点序号必须是整数' })
  @Min(1, { message: '节点序号从 1 开始' })
  nodeOrder!: number

  @ApiProperty({
    description: '审批人用户 ID',
    type: 'array',
    items: {
      type: 'string',
    },
  })
  @IsArray({ message: '审批人必须是数组' })
  @ArrayMinSize(1, { message: '自选节点至少选择一位审批人' })
  @IsUUID('7', { each: true, message: '审批人 ID 格式不正确' })
  approverIds!: string[]
}

/**
 * 发起审批请求
 */
export class SubmitApprovalInstanceReqDto {
  @ApiProperty({ description: '模板 ID' })
  @IsUUID('7', { message: '模板 ID 格式不正确' })
  templateId!: string

  @ApiPropertyOptional({ description: '标题，默认「模板名 - 发起人 - 日期」' })
  @IsOptional()
  @IsString()
  @MaxLength(128, { message: '标题不能超过 128 字' })
  title?: string

  @ApiProperty({ description: '表单值', type: Object })
  @IsObject({ message: '表单值必须是对象' })
  formData!: IApprovalFormValue

  @ApiPropertyOptional({
    description: '「发起人自选」节点的审批人，只对生效的自选节点生效',
    type: () => [ApprovalNodeApproverReqDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApprovalNodeApproverReqDto)
  nodeApprovers?: ApprovalNodeApproverReqDto[]

  @ApiPropertyOptional({ description: '驳回后重新提交的来源实例 ID' })
  @IsOptional()
  @IsUUID('7', { message: '来源实例 ID 格式不正确' })
  resubmitFromId?: string
}

/**
 * 需要发起人自选审批人的节点
 */
export class ApprovalSelfSelectNodeDto {
  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '多人审批模式' })
  multiMode!: string
}

/**
 * 发起页可选模板：附上需要申请人选人的节点
 */
export class ApprovalAvailableTemplateDto extends SysApprovalTemplateEntityDto {
  @ApiProperty({
    description: '需要发起人自选审批人的节点',
    type: () => [ApprovalSelfSelectNodeDto],
  })
  selfSelectNodes!: ApprovalSelfSelectNodeDto[]
}

/**
 * 自选审批人候选人：申请人没有用户管理权限，这里只暴露昵称与 ID
 */
export class ApprovalApproverCandidateDto {
  @ApiProperty({ description: '用户 ID' })
  id!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string
}

/**
 * 我的申请分页查询（按发起人与标题 / 状态 / 时间过滤）
 */
export class FindMyApprovalInstancePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '标题' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: '实例状态', enum: ApprovalInstanceStatusEnumValues })
  @IsOptional()
  @IsEnumValues(ApprovalInstanceStatusEnumValues, { message: '实例状态不正确' })
  status?: IApprovalInstanceStatusEnum

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

/**
 * 待我审批 / 我审批的分页查询：标题与时间过滤的是实例
 */
export class FindApprovalTaskPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '标题' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

export class FindMyApprovalInstancePageResDto extends PageResDto<SysApprovalInstanceEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysApprovalInstanceEntityDto],
  })
  override data: SysApprovalInstanceEntityDto[] = []
}

/**
 * 抄送我的分页查询：在实例筛选基础上支持按已读状态过滤
 */
export class FindMyApprovalCcPageReqDto extends FindMyApprovalInstancePageReqDto {
  @ApiPropertyOptional({ description: '是否已读', enum: YesOrNoEnumValues })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '已读状态不正确' })
  isRead?: IYesOrNoEnum
}

/**
 * 抄送我的列表项：实例信息 + 抄送记录
 */
export class ApprovalCcItemDto extends SysApprovalInstanceEntityDto {
  @ApiProperty({ description: '抄送记录 ID' })
  ccId!: string

  @ApiProperty({ description: '是否已读', enum: YesOrNoEnumMap })
  isRead!: IYesOrNoEnum
}

export class FindMyApprovalCcPageResDto extends PageResDto<ApprovalCcItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalCcItemDto],
  })
  override data: ApprovalCcItemDto[] = []
}

/**
 * 待办 / 已办列表项：实例信息 + 我的任务
 */
export class ApprovalTaskItemDto extends SysApprovalInstanceEntityDto {
  @ApiProperty({ description: '我的任务 ID' })
  taskId!: string

  @ApiProperty({ description: '任务状态' })
  taskStatus!: string

  @ApiProperty({ description: '节点序号' })
  taskNodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  taskNodeName!: string

  @ApiProperty({ description: '处理时间', type: Date, nullable: true })
  taskActedAt!: Date | null

  @ApiProperty({ description: '委托来源审批人名称，非委托任务为空', type: String, nullable: true })
  taskOriginApproverName!: string | null
}

export class FindApprovalTaskPageResDto extends PageResDto<ApprovalTaskItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalTaskItemDto],
  })
  override data: ApprovalTaskItemDto[] = []
}

/**
 * 节点进度：节点定义 + 该节点下的任务
 */
export class ApprovalNodeProgressDto {
  @ApiProperty({ description: '节点序号' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  nodeName!: string

  @ApiProperty({ description: '多人审批模式' })
  multiMode!: string

  @ApiProperty({
    description: '节点任务',
    type: () => [SysApprovalTaskEntityDto],
  })
  tasks!: SysApprovalTaskEntityDto[]

  @ApiProperty({
    description: '审批人名称（与任务顺序一致）',
    type: 'array',
    items: { type: 'string' },
  })
  approverNames!: string[]

  @ApiProperty({
    description: '委托来源审批人名称（与任务顺序一致，非委托任务为空字符串）',
    type: 'array',
    items: { type: 'string' },
  })
  originApproverNames!: string[]
}

/**
 * 实例详情：实例 + 节点进度 + 流转日志 + 当前用户可处理的待办
 */
export class ApprovalInstanceDetailResDto {
  @ApiProperty({
    description: '实例',
    type: () => SysApprovalInstanceEntityDto,
  })
  instance!: SysApprovalInstanceEntityDto

  @ApiProperty({
    description: '节点进度',
    type: () => [ApprovalNodeProgressDto],
  })
  nodes!: ApprovalNodeProgressDto[]

  @ApiProperty({
    description: '流转日志',
    type: () => [SysApprovalLogEntityDto],
  })
  logs!: SysApprovalLogEntityDto[]

  @ApiProperty({
    description: '当前用户在该实例上的待办任务',
    type: () => SysApprovalTaskEntityDto,
    nullable: true,
  })
  myTask!: SysApprovalTaskEntityDto | null
}

/**
 * 待办数量
 */
export class ApprovalTodoCountResDto {
  @ApiProperty({ description: '待办数量' })
  count!: number
}

/**
 * 路径参数：审批相关资源 ID
 */
export class ApprovalIdParamDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID 格式不正确' })
  id!: string
}

/**
 * 发起人撤回
 */
export class CancelApprovalInstanceReqDto {
  @ApiPropertyOptional({ description: '撤回原因' })
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: '撤回原因不能为空' })
  reason?: string
}
