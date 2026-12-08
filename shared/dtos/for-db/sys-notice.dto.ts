import type { SysNoticeEntity } from '~db/entities/sys-notice.entity'
import type { INoticeStatusEnum, INoticeTypeEnum, IYesOrNoEnum } from '~shared/enums'
import type { EntityDtoInstance } from './entity-constraint'
import { ApiProperty } from '@nestjs/swagger'
import { YesOrNoEnumMap } from '~shared/enums'
import { BaseEntityDto } from './base.dto'

/**
 * 系统通知公告
 */
export class SysNoticeEntityDto extends BaseEntityDto implements EntityDtoInstance<SysNoticeEntity> {
  @ApiProperty({ description: '公告标题' })
  noticeTitle!: string

  @ApiProperty({ description: '公告类型' })
  noticeType!: INoticeTypeEnum

  @ApiProperty({ description: '公告内容' })
  noticeContent!: string

  @ApiProperty({ description: '状态' })
  status!: INoticeStatusEnum

  @ApiProperty({ description: '是否删除', enum: YesOrNoEnumMap })
  isDelete!: IYesOrNoEnum

  @ApiProperty({ description: '备注', type: String, nullable: true })
  remark!: string | null
}
