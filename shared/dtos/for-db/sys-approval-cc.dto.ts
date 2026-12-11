import type { SysApprovalCcEntity } from '~db/entities/sys-approval-cc.entity'
import type { IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 审批抄送记录
 */
export class SysApprovalCcEntityDto extends BaseEntityDto implements EntityDtoInstance<SysApprovalCcEntity> {
  @ApiProperty({ description: '实例 ID' })
  instanceId!: string

  @ApiProperty({ description: '抄送人 ID' })
  userId!: string

  @ApiProperty({ description: '是否已读', enum: YesOrNoEnumMap })
  isRead!: IYesOrNoEnum
}
