/**
 * 操作日志接口的 DTO：分页查询与详情查询。
 */
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator'
import { SysOperLogEntityDto } from '~shared/dtos/for-db'
import { OperLogBusinessTypeEnumMap, OperLogBusinessTypeEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

/**
 * 分页查询操作日志请求
 */
export class FindMonitorOperLogPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '操作模块' })
  @IsOptional()
  @IsString()
  title?: string

  @ApiPropertyOptional({ description: '操作人' })
  @IsOptional()
  @IsString()
  operName?: string

  @ApiPropertyOptional({ description: '业务类型', enum: OperLogBusinessTypeEnumMap })
  @IsOptional()
  @IsEnumValues(OperLogBusinessTypeEnumValues, { message: '业务类型不正确' })
  businessType?: IOperLogBusinessTypeEnum

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

export class FindMonitorOperLogPageResDto extends PageResDto<SysOperLogEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysOperLogEntityDto],
  })
  override data: SysOperLogEntityDto[] = []
}

/**
 * 查询操作日志详情请求
 */
export class FindMonitorOperLogDetailReqDto {
  @ApiProperty({ description: '日志ID' })
  @IsUUID('7', { message: '日志ID格式不正确' })
  id!: string
}

export class FindMonitorOperLogDetailResDto extends SysOperLogEntityDto {}
