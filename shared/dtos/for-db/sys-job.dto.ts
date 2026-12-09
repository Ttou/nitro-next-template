import type { SysJobEntity } from '~db/entities/sys-job.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumValues } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 定时任务
 *
 * `nextRunAt` 为按 Cron 表达式计算的派生字段，不落库
 */
export class SysJobEntityDto extends BaseEntityDto implements EntityDtoInstance<SysJobEntity> {
  @ApiProperty({ description: '任务名称' })
  jobName!: string

  @ApiProperty({ description: '任务处理器' })
  jobKey!: string

  @ApiProperty({ description: 'Cron 表达式' })
  cronExpression!: string

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumValues })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumValues })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null

  @ApiProperty({
    description: '下次执行时间',
    type: Date,
    nullable: true,
    required: false,
  })
  nextRunAt?: Date | null
}
