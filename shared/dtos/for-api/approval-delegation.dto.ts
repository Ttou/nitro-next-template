import type { IApprovalDelegationStatusEnum, IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'
import { SysApprovalDelegationEntityDto } from '~shared/dtos/for-db'
import { ApprovalDelegationStatusEnumValues, YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 审批委托分页查询：只看自己的委托规则
 */
export class FindApprovalDelegationPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '是否启用', enum: YesOrNoEnumValues })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态不正确' })
  isAvailable?: IYesOrNoEnum
}

/**
 * 新建审批委托：委托人固定为当前登录用户
 */
export class CreateApprovalDelegationReqDto {
  @ApiProperty({ description: '代理人用户 ID' })
  @IsUUID('7', { message: '代理人 ID 格式不正确' })
  delegateId!: string

  @ApiProperty({ description: '生效开始时间' })
  @IsDateString({}, { message: '生效开始时间格式不正确' })
  beginTime!: string

  @ApiProperty({ description: '生效结束时间' })
  @IsDateString({}, { message: '生效结束时间格式不正确' })
  endTime!: string

  @ApiPropertyOptional({ description: '是否启用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  @MaxLength(200, { message: '备注不能超过 200 字' })
  remark?: string
}

/**
 * 更新审批委托
 */
export class UpdateApprovalDelegationReqDto extends CreateApprovalDelegationReqDto {
  @ApiProperty({ description: '委托规则 ID' })
  @IsUUID('7', { message: '委托规则 ID 格式不正确' })
  id!: string
}

/**
 * 委托列表项：附代理人名称与实时计算的状态
 */
export class ApprovalDelegationItemDto extends SysApprovalDelegationEntityDto {
  @ApiProperty({ description: '代理人名称' })
  delegateName!: string

  @ApiProperty({ description: '生效状态', enum: ApprovalDelegationStatusEnumValues })
  status!: IApprovalDelegationStatusEnum
}

export class FindApprovalDelegationPageResDto extends PageResDto<ApprovalDelegationItemDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [ApprovalDelegationItemDto],
  })
  override data: ApprovalDelegationItemDto[] = []
}

/**
 * 代理人候选人：只暴露 ID 与昵称
 */
export class ApprovalDelegationCandidateDto {
  @ApiProperty({ description: '用户 ID' })
  id!: string

  @ApiProperty({ description: '昵称' })
  nickName!: string
}
