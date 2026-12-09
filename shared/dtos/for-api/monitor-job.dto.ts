/**
 * 定时任务接口的 DTO：分页、任务处理器选项、新增、修改、启停与手动执行。
 */
import type { IYesOrNoEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'
import { SysJobEntityDto } from '~shared/dtos/for-db'
import { YesOrNoEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

export class FindMonitorJobPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '任务名称' })
  @IsOptional()
  @IsString()
  jobName?: string

  @ApiPropertyOptional({ description: '任务处理器' })
  @IsOptional()
  @IsString()
  jobKey?: string

  @ApiPropertyOptional({ description: '是否启用', enum: YesOrNoEnumValues })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态枚举值不正确' })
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

export class FindMonitorJobPageResDto extends PageResDto<SysJobEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysJobEntityDto],
  })
  override data: SysJobEntityDto[] = []
}

/** 可调度的内置任务处理器，供新增/编辑表单选择 */
export class FindMonitorJobTaskOptionResDto {
  @ApiProperty({ description: '任务处理器' })
  jobKey!: string

  @ApiProperty({ description: '任务名称' })
  jobName!: string
}

export class CreateMonitorJobReqDto {
  @ApiProperty({ description: '任务名称' })
  @IsString()
  jobName!: string

  @ApiProperty({ description: '任务处理器' })
  @IsString()
  jobKey!: string

  @ApiProperty({ description: 'Cron 表达式' })
  @IsString()
  @MaxLength(120, { message: 'Cron 表达式不能超过120个字符' })
  cronExpression!: string

  @ApiPropertyOptional({ description: '是否启用', enum: YesOrNoEnumValues })
  @IsOptional()
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态枚举值不正确' })
  isAvailable?: IYesOrNoEnum

  @ApiPropertyOptional({ description: '备注' })
  @IsOptional()
  @IsString()
  remark?: string
}

export class UpdateMonitorJobReqDto extends CreateMonitorJobReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}

export class UpdateMonitorJobAvailableReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumValues })
  @IsEnumValues(YesOrNoEnumValues, { message: '启用状态枚举值不正确' })
  isAvailable!: IYesOrNoEnum
}

export class RunMonitorJobReqDto {
  @ApiProperty({ description: 'ID' })
  @IsUUID('7', { message: 'ID格式不正确' })
  id!: string
}
