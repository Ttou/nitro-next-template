import type { Opt } from '@mikro-orm/core'
import type { INoticeStatusEnum, INoticeTypeEnum, IYesOrNoEnum } from '../../shared/enums/index.ts'
import { Entity, Enum, Property } from '@mikro-orm/decorators/legacy'
import { NoticeStatusEnum, NoticeStatusEnumValues, NoticeTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 通知公告表 sys_notice：noticeType 区分通知与公告，status 控制发布状态。
 *
 * 仅正常状态的公告计入用户未读数。
 */
@Entity({ tableName: 'sys_notice' })
export class SysNoticeEntity extends BaseEntity {
  @Property({ type: 'string' })
  noticeTitle!: string

  @Enum({
    items: () => NoticeTypeEnumValues,
  })
  noticeType!: INoticeTypeEnum

  @Property({ type: 'text' })
  noticeContent!: string

  /** 发布状态，默认正常 */
  @Enum({
    items: () => NoticeStatusEnumValues,
    default: NoticeStatusEnum.NORMAL,
  })
  status!: Opt<INoticeStatusEnum>

  @Enum({
    items: () => YesOrNoEnumValues,
    default: YesOrNoEnum.NO,
  })
  isDelete!: Opt<IYesOrNoEnum>

  @Property({ type: 'string', nullable: true })
  remark?: string | null
}
