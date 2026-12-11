/**
 * 系统部门接口的 DTO：列表查询、增删改与导入结果。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { IsEnumValues } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemDeptListReqDto {
  @ApiPropertyOptional({ description: '部门名称' })
  @IsOptional()
  @IsString()
  deptName?: string

  @ApiPropertyOptional({ description: '部门标识' })
  @IsOptional()
  @IsString()
  deptKey?: string

  @ApiPropertyOptional({ description: '可用状态', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum
}

export class CreateSystemDeptReqDto {
  @ApiPropertyOptional({ description: '父部门ID' })
  @IsOptional()
  @IsUUID('7', { message: '父部门ID格式不正确' })
  parentId?: string

  @ApiProperty({ description: '部门名称' })
  @IsString()
  @IsNotEmpty({ message: '部门名称不能为空' })
  deptName!: string

  @ApiProperty({ description: '部门标识' })
  @IsString()
  @IsNotEmpty({ message: '部门标识不能为空' })
  deptKey!: string

  @ApiPropertyOptional({ description: '部门负责人用户 ID' })
  @IsOptional()
  @IsUUID('7', { message: '部门负责人 ID 格式不正确' })
  leaderUserId?: string

  @ApiPropertyOptional({ description: '可用状态', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateSystemDeptReqDto extends CreateSystemDeptReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 导入系统部门响应传输对象
 */
export class ImportSystemDeptResDto extends ImportResultDto {}
