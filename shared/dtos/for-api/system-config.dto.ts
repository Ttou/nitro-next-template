/**
 * 系统参数接口的 DTO：按 key 查询、分页查询、新增、修改与导入结果。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysConfigEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemConfigByKeyReqDto {
  @ApiProperty({ description: '参数键名' })
  @IsString()
  @IsNotEmpty({ message: '参数键名不能为空' })
  configKey!: string
}

export class FindSystemConfigPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '参数名称' })
  @IsOptional()
  @IsString()
  configName?: string

  @ApiPropertyOptional({ description: '参数标识' })
  @IsOptional()
  @IsString()
  configKey?: string

  @ApiPropertyOptional({ description: '是否内置参数', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '内置参数枚举值不正确' })
  isBuiltin?: IYesOrNoEnum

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

export class FindSystemConfigPageResDto extends PageResDto<SysConfigEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysConfigEntityDto],
  })
  override data: SysConfigEntityDto[] = []
}

export class CreateSystemConfigReqDto {
  @ApiProperty({ description: '参数名称' })
  @IsString()
  @IsNotEmpty({ message: '参数名称不能为空' })
  configName!: string

  @ApiProperty({ description: '参数标识' })
  @IsString()
  @IsNotEmpty({ message: '参数标识不能为空' })
  configKey!: string

  @ApiProperty({ description: '参数键值' })
  @IsString()
  @IsNotEmpty({ message: '参数键值不能为空' })
  configValue!: string

  @ApiPropertyOptional({ description: '是否内置参数', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '内置参数枚举值不正确' })
  isBuiltin?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateSystemConfigReqDto extends CreateSystemConfigReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 导入系统配置响应传输对象
 */
export class ImportSystemConfigResDto extends ImportResultDto {}
