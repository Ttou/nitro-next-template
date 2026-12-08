/**
 * 系统岗位接口的 DTO：分页查询、增删改与导入结果。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysPostEntityExcludeRelationDto } from '~shared/dtos/for-db'
import { YesOrNoEnumMap, YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'
import { ImportResultDto } from './import-result.dto'

export class FindSystemPostPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '岗位标识' })
  @IsOptional()
  @IsString()
  postKey?: string

  @ApiPropertyOptional({ description: '岗位名称' })
  @IsOptional()
  @IsString()
  postName?: string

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

export class FindSystemPostPageResDto extends PageResDto<SysPostEntityExcludeRelationDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysPostEntityExcludeRelationDto],
  })
  override data: SysPostEntityExcludeRelationDto[] = []
}

export class CreateSystemPostReqDto {
  @ApiProperty({ description: '岗位名称' })
  @IsString()
  @IsNotEmpty({ message: '岗位名称不能为空' })
  postName!: string

  @ApiProperty({ description: '岗位标识' })
  @IsString()
  @IsNotEmpty({ message: '岗位标识不能为空' })
  postKey!: string

  @ApiPropertyOptional({ description: '是否可用', enum: YesOrNoEnumMap })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '可用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateSystemPostReqDto extends CreateSystemPostReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

/**
 * 导入系统岗位响应传输对象
 */
export class ImportSystemPostResDto extends ImportResultDto {}
