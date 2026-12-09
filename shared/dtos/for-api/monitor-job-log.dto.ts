/**
 * 调度日志接口的 DTO：分页查询。
 */
import type { IJobRunStatusEnum, IJobTriggerTypeEnum } from '~shared/enums'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsDateString, IsOptional, IsString } from 'class-validator'
import { SysJobLogEntityDto } from '~shared/dtos/for-db'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '~shared/enums'
import { PageReqDto, PageResDto } from '../page.dto'
import { IsEnumValues } from '../validators'

export class FindMonitorJobLogPageReqDto extends PageReqDto {
  @ApiPropertyOptional({ description: '任务名称' })
  @IsOptional()
  @IsString()
  jobName?: string

  @ApiPropertyOptional({ description: '任务处理器' })
  @IsOptional()
  @IsString()
  jobKey?: string

  @ApiPropertyOptional({ description: '执行方式', enum: JobTriggerTypeEnumValues })
  @IsOptional()
  @IsEnumValues(JobTriggerTypeEnumValues, { message: '执行方式枚举值不正确' })
  triggerType?: IJobTriggerTypeEnum

  @ApiPropertyOptional({ description: '执行状态', enum: JobRunStatusEnumValues })
  @IsOptional()
  @IsEnumValues(JobRunStatusEnumValues, { message: '执行状态枚举值不正确' })
  status?: IJobRunStatusEnum

  @ApiPropertyOptional({ description: '开始时间' })
  @IsOptional()
  @IsDateString({}, { message: '开始时间格式不正确' })
  beginTime?: string

  @ApiPropertyOptional({ description: '结束时间' })
  @IsOptional()
  @IsDateString({}, { message: '结束时间格式不正确' })
  endTime?: string
}

export class FindMonitorJobLogPageResDto extends PageResDto<SysJobLogEntityDto> {
  @ApiProperty({
    description: '分页数据',
    type: () => [SysJobLogEntityDto],
  })
  override data: SysJobLogEntityDto[] = []
}
