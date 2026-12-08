/**
 * 字典类型接口的 DTO：分页查询、增删改、按类型查字典项与导入结果。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysDictDataEntityDto, SysDictTypeEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemDictTypePageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '字典名称' })
  @IsOptional()
  @IsString()
  dictName?: string

  @ApiPropertyOptional({ description: '字典类型' })
  @IsOptional()
  @IsString()
  dictType?: string

  @ApiPropertyOptional({ description: '可用状态', enum: YesOrNoEnumMap })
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

export class FindSystemDictTypePageResDto extends PageResDto<SysDictTypeEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysDictTypeEntityDto],
  })
  override data: SysDictTypeEntityDto[] = []
}

export class CreateSystemDictTypeReqDto {
  @ApiProperty({ description: '字典名称' })
  @IsString()
  @IsNotEmpty({ message: '字典名称不能为空' })
  dictName!: string

  @ApiProperty({ description: '字典类型' })
  @IsString()
  @IsNotEmpty({ message: '字典类型不能为空' })
  dictType!: string

  @ApiPropertyOptional({ description: '可用状态', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateSystemDictTypeReqDto extends CreateSystemDictTypeReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

export class FindSystemDictDetailByKeyReqDto {
  @ApiProperty({ description: '字典类型' })
  @IsString()
  @IsNotEmpty({ message: '字典类型不能为空' })
  dictType!: string
}

export class FindSystemDictDetailByKeyResDto extends SysDictDataEntityDto {}

/**
 * 导入系统字典类型响应传输对象
 */
export class ImportSystemDictTypeResDto extends ImportResultDto {}
