import type { IApprovalApproverTypeEnum, IApprovalConditionOperatorEnum, IApprovalMultiModeEnum } from '~shared/enums'
import type { IApprovalFlowGraph, IApprovalFormRule } from '~shared/types'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { SysApprovalTemplateEntityDto, SysApprovalTemplateNodeEntityDto } from '~shared/dtos/for-db'
import { ApprovalApproverTypeEnumValues, ApprovalConditionOperatorEnumValues, ApprovalMultiModeEnumValues, YesOrNoEnumMap } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 节点条件定义：按表单值决定该节点是否参与审批
 */
export class ApprovalNodeConditionReqDto {
  @ApiProperty({ description: '条件字段（表单规则的 field）' })
  @IsString()
  @IsNotEmpty({ message: '条件字段不能为空' })
  @MaxLength(64, { message: '条件字段不能超过 64 个字符' })
  field!: string

  @ApiProperty({ description: '条件运算符', enum: ApprovalConditionOperatorEnumValues })
  @IsEnumValues(ApprovalConditionOperatorEnumValues, { message: '条件运算符不正确' })
  operator!: IApprovalConditionOperatorEnum

  @ApiPropertyOptional({
    description: '比较值：in / notIn 传数组，其余传字符串；empty / notEmpty 不需要',
    oneOf: [
      { type: 'string' },
      {
        type: 'array',
        items: { type: 'string' },
      },
    ],
  })
  @IsOptional()
  value?: string | string[]
}

/**
 * 模板节点定义
 */
export class ApprovalTemplateNodeReqDto {
  @ApiProperty({ description: '节点序号，从 1 递增' })
  @IsInt({ message: '节点序号必须是整数' })
  @Min(1, { message: '节点序号从 1 开始' })
  nodeOrder!: number

  @ApiProperty({ description: '节点名称' })
  @IsString()
  @IsNotEmpty({ message: '节点名称不能为空' })
  @MaxLength(64, { message: '节点名称不能超过 64 个字符' })
  nodeName!: string

  @ApiProperty({ description: '审批人类型', enum: ApprovalApproverTypeEnumValues })
  @IsEnumValues(ApprovalApproverTypeEnumValues, { message: '审批人类型不正确' })
  approverType!: IApprovalApproverTypeEnum

  @ApiPropertyOptional({
    description: '审批人取值（用户 ID 或角色 ID）',
    type: 'array',
    items: { type: 'string' },
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50, { message: '单节点审批人不能超过 50 个' })
  approverValues?: string[]

  @ApiPropertyOptional({ description: '多人审批模式', enum: ApprovalMultiModeEnumValues })
  @IsOptional()
  @IsEnumValues(ApprovalMultiModeEnumValues, { message: '多人审批模式不正确' })
  multiMode?: IApprovalMultiModeEnum

  @ApiPropertyOptional({ description: '是否允许转交' })
  @IsOptional()
  @IsBoolean()
  allowTransfer?: boolean

  @ApiPropertyOptional({
    description: '节点条件：满足才执行该节点，不传表示无条件',
    type: () => ApprovalNodeConditionReqDto,
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => ApprovalNodeConditionReqDto)
  condition?: ApprovalNodeConditionReqDto
}

/**
 * 模板分页查询请求
 */
export class FindApprovalTemplatePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '模板名称' })
  @IsOptional()
  @IsString()
  templateName?: string

  @ApiPropertyOptional({ description: '模板标识' })
  @IsOptional()
  @IsString()
  templateKey?: string

  @ApiPropertyOptional({ description: '分类' })
  @IsOptional()
  @IsString()
  category?: string
}

/**
 * 模板列表摘要：不返回 formSchema / ccUserIds / 周期配置，详情接口再取全量
 */
export class ApprovalTemplateSummaryDto {
  @ApiProperty({ description: '模板 ID' })
  id!: string

  @ApiProperty({ description: '模板标识' })
  templateKey!: string

  @ApiProperty({ description: '模板名称' })
  templateName!: string

  @ApiProperty({ description: '分类' })
  category!: string

  @ApiProperty({ description: '图标', type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ description: '版本号' })
  version!: number

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: string

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null

  @ApiProperty({ description: '创建时间', type: Date })
  createdAt!: Date

  @ApiProperty({ description: '更新时间', type: Date })
  updatedAt!: Date
}

export class FindApprovalTemplatePageResDto extends PageResDto<ApprovalTemplateSummaryDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalTemplateSummaryDto],
  })
  override data: ApprovalTemplateSummaryDto[] = []
}

/**
 * 新增审批模板请求
 */
export class CreateApprovalTemplateReqDto {
  @ApiProperty({ description: '模板标识' })
  @IsString()
  @IsNotEmpty({ message: '模板标识不能为空' })
  @MaxLength(64, { message: '模板标识不能超过 64 个字符' })
  templateKey!: string

  @ApiProperty({ description: '模板名称' })
  @IsString()
  @IsNotEmpty({ message: '模板名称不能为空' })
  @MaxLength(64, { message: '模板名称不能超过 64 个字符' })
  templateName!: string

  @ApiProperty({ description: '分类' })
  @IsString()
  @IsNotEmpty({ message: '分类不能为空' })
  @MaxLength(32, { message: '分类不能超过 32 个字符' })
  category!: string

  @ApiPropertyOptional({ description: '图标' })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: '图标不能超过 64 个字符' })
  icon?: string

  @ApiProperty({
    description: '表单规则（form-create 设计器产出）',
    type: 'array',
    items: { type: 'object' },
  })
  @IsArray({ message: '表单规则必须是数组' })
  @ArrayMaxSize(200, { message: '表单规则不能超过 200 项' })
  formSchema!: IApprovalFormRule[]

  @ApiPropertyOptional({
    description: '流程图（Vue Flow 设计器产出）；传入时以流程图为准，服务端归一化出审批节点',
    type: Object,
  })
  @IsOptional()
  @IsObject({ message: '流程图必须是对象' })
  flowGraph?: IApprovalFlowGraph

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: '备注不能超过 255 字' })
  remark?: string

  @ApiPropertyOptional({
    description: '抄送人用户 ID（只知会，不参与审批）',
    type: 'array',
    items: { type: 'string' },
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50, { message: '抄送人不能超过 50 个' })
  @IsString({ each: true })
  ccUserIds?: string[]

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean

  @ApiPropertyOptional({ description: '是否启用周期性发起' })
  @IsOptional()
  @IsBoolean()
  periodicEnabled?: boolean

  @ApiPropertyOptional({ description: '周期性发起 cron（5 或 6 段，秒可省略）' })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: 'cron 不能超过 64 个字符' })
  periodicCron?: string

  @ApiPropertyOptional({ description: '周期性发起人用户 ID' })
  @IsOptional()
  @IsUUID('7', { message: '周期性发起人 ID 格式不正确' })
  periodicApplicantId?: string

  @ApiPropertyOptional({
    description: '审批节点；传入 flowGraph 时可省略，服务端从流程图归一化',
    type: () => [ApprovalTemplateNodeReqDto],
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: '至少需要一个审批节点' })
  @ArrayMaxSize(20, { message: '审批节点不能超过 20 个' })
  @ValidateNested({ each: true })
  @Type(() => ApprovalTemplateNodeReqDto)
  nodes?: ApprovalTemplateNodeReqDto[]
}

/**
 * 修改审批模板请求
 */
export class UpdateApprovalTemplateReqDto extends CreateApprovalTemplateReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 模板详情：模板 + 节点
 */
export class ApprovalTemplateDetailResDto extends SysApprovalTemplateEntityDto {
  @ApiProperty({
    description: '审批节点',
    type: () => [SysApprovalTemplateNodeEntityDto],
  })
  nodes!: SysApprovalTemplateNodeEntityDto[]
}
