/**
 * 系统角色接口的 DTO：分页查询、增删改与导入结果。
 */
import type { IDataScopeEnum, IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysDeptEntityExcludeRelationDto, SysRoleEntityExcludeRelationDto } from '~shared/dtos/for-db'
import { DataScopeEnum, DataScopeEnumValues, YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemRolePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '角色名称' })
  @IsOptional()
  @IsString()
  roleName?: string

  @ApiPropertyOptional({ description: '角色标识' })
  @IsOptional()
  @IsString()
  roleKey?: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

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
 * 系统角色（含自定义数据范围部门）
 */
export class SysRoleEntityWithDeptsRelationDto extends SysRoleEntityExcludeRelationDto {
  @ApiProperty({
    description: '自定义数据范围部门列表',
    type: () => [SysDeptEntityExcludeRelationDto],
  })
  depts!: SysDeptEntityExcludeRelationDto[]
}

export class FindSystemRolePageResDto extends PageResDto<SysRoleEntityWithDeptsRelationDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysRoleEntityWithDeptsRelationDto],
  })
  override data: SysRoleEntityWithDeptsRelationDto[] = []
}

export class CreateSystemRoleReqDto {
  @ApiProperty({ description: '角色名称' })
  @IsString()
  @IsNotEmpty({ message: '角色名称不能为空' })
  roleName!: string

  @ApiProperty({ description: '角色标识' })
  @IsString()
  @IsNotEmpty({ message: '角色标识不能为空' })
  roleKey!: string

  @ApiPropertyOptional({ description: '数据范围', enum: DataScopeEnumValues, default: DataScopeEnum.ALL })
  @IsOptional()
  @IsEnumValues(DataScopeEnumValues, { message: '数据范围枚举值不正确' })
  dataScope: IDataScopeEnum = DataScopeEnum.ALL

  @ApiPropertyOptional({
    description: '自定义数据范围部门ID列表',
    type: 'array',
    items: { type: 'string' },
    default: [],
  })
  @IsArray()
  @IsUUID('7', { each: true, message: '部门ID格式不正确' })
  deptIds: string[] = []

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateSystemRoleReqDto extends CreateSystemRoleReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 导入系统角色响应传输对象
 */
export class ImportSystemRoleResDto extends ImportResultDto {}
