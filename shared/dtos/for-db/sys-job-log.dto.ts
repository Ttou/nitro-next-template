import type { SysJobLogEntity } from '~db/entities/sys-job-log.entity'
import type { IJobRunStatusEnum, IJobTriggerTypeEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '~shared/enums'

/**
 * 定时任务执行日志
 */
export class SysJobLogEntityDto implements EntityDtoInstance<SysJobLogEntity> {
  @ApiProperty({ description: '主键' })
  id!: string

  @ApiProperty({ description: '任务ID' })
  jobId!: string

  @ApiProperty({ description: '任务名称' })
  jobName!: string

  @ApiProperty({ description: '任务处理器' })
  jobKey!: string

  @ApiProperty({ description: '执行方式', enum: JobTriggerTypeEnumValues })
  triggerType!: IJobTriggerTypeEnum

  @ApiProperty({ description: '执行状态', enum: JobRunStatusEnumValues })
  status!: IJobRunStatusEnum

  @ApiProperty({ description: '执行结果', type: String, nullable: true })
  message!: string | null

  @ApiProperty({ description: '失败信息', type: String, nullable: true })
  errorMsg!: string | null

  @ApiProperty({ description: '触发人', type: String, nullable: true })
  triggerBy!: string | null

  @ApiProperty({ description: '开始时间' })
  startedAt!: Date

  @ApiProperty({ description: '结束时间', type: Date, nullable: true })
  endedAt!: Date | null

  @ApiProperty({ description: '耗时（毫秒）', type: Number })
  costTime!: number
}
