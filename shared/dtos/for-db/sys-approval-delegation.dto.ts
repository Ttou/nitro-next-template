import type { SysApprovalDelegationEntity } from '~db/entities/sys-approval-delegation.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 审批委托规则
 */
export class SysApprovalDelegationEntityDto extends BaseEntityDto implements EntityDtoInstance<SysApprovalDelegationEntity> {
  @ApiProperty({ description: '委托人用户 ID' })
  delegatorId!: string

  @ApiProperty({ description: '代理人用户 ID' })
  delegateId!: string

  @ApiProperty({ description: '生效开始时间' })
  beginTime!: Date

  @ApiProperty({ description: '生效结束时间' })
  endTime!: Date

  @ApiProperty({ description: '是否启用', enum: YesOrNoEnumMap })
  isAvailable!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
