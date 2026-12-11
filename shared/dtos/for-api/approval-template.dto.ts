import type { IApprovalApproverTypeEnum, IApprovalMultiModeEnum } from '~shared/enums'
import type { IApprovalFormRule } from '~shared/types'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator'
import { SysApprovalTemplateEntityDto, SysApprovalTemplateNodeEntityDto } from '~shared/dtos/for-db'
import { ApprovalApproverTypeEnumValues, ApprovalMultiModeEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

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
  approverValues?: string[]

  @ApiPropertyOptional({ description: '多人审批模式', enum: ApprovalMultiModeEnumValues })
  @IsOptional()
  @IsEnumValues(ApprovalMultiModeEnumValues, { message: '多人审批模式不正确' })
  multiMode?: IApprovalMultiModeEnum

  @ApiPropertyOptional({ description: '是否允许转交' })
  @IsOptional()
  @IsBoolean()
  allowTransfer?: boolean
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

export class FindApprovalTemplatePageResDto extends PageResDto<SysApprovalTemplateEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysApprovalTemplateEntityDto],
  })
  override data: SysApprovalTemplateEntityDto[] = []
}

/**
 * 新增审批模板请求
 */
export class CreateApprovalTemplateReqDto {
  @ApiProperty({ description: '模板标识' })
  @IsString()
  @IsNotEmpty({ message: '模板标识不能为空' })
  templateKey!: string

  @ApiProperty({ description: '模板名称' })
  @IsString()
  @IsNotEmpty({ message: '模板名称不能为空' })
  templateName!: string

  @ApiProperty({ description: '分类' })
  @IsString()
  @IsNotEmpty({ message: '分类不能为空' })
  category!: string

  @ApiPropertyOptional({ description: '图标' })
  @IsOptional()
  @IsString()
  icon?: string

  @ApiProperty({
    description: '表单规则（form-create 设计器产出）',
    type: 'array',
    items: { type: 'object' },
  })
  @IsArray({ message: '表单规则必须是数组' })
  formSchema!: IApprovalFormRule[]

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string

  @ApiPropertyOptional({
    description: '抄送人用户 ID（只知会，不参与审批）',
    type: 'array',
    items: { type: 'string' },
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ccUserIds?: string[]

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean

  @ApiProperty({
    description: '审批节点',
    type: () => [ApprovalTemplateNodeReqDto],
  })
  @IsArray()
  @ArrayMinSize(1, { message: '至少需要一个审批节点' })
  @ValidateNested({ each: true })
  @Type(() => ApprovalTemplateNodeReqDto)
  nodes!: ApprovalTemplateNodeReqDto[]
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
