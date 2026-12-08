/**
 * 字典数据接口的 DTO：列表查询、增删改与导入结果。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { IsEnumValues } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemDictDataListReqDto {
  @ApiProperty({ description: '字典类型' })
  @IsString()
  @IsNotEmpty({ message: '字典类型不能为空' })
  dictType!: string

  @ApiPropertyOptional({ description: '字典标签' })
  @IsOptional()
  @IsString()
  dictLabel?: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum
}

export class CreateSystemDictDataReqDto {
  @ApiProperty({ description: '字典标签' })
  @IsString()
  @IsNotEmpty({ message: '字典标签不能为空' })
  dictLabel!: string

  @ApiProperty({ description: '字典值' })
  @IsString()
  @IsNotEmpty({ message: '字典值不能为空' })
  dictValue!: string

  @ApiProperty({ description: '字典类型' })
  @IsString()
  @IsNotEmpty({ message: '字典类型不能为空' })
  dictType!: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateSystemDictDataReqDto extends CreateSystemDictDataReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 导入系统字典数据响应传输对象
 */
export class ImportSystemDictDataResDto extends ImportResultDto {}
