import { defineEntity, p } from '@mikro-orm/core'
import { NoticeStatusEnum, NoticeStatusEnumValues, NoticeTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

/**
 * 通知公告表 sys_notice：noticeType 区分通知与公告，status 控制发布状态。
 *
 * 仅正常状态的公告计入用户未读数。
 */
const SysNoticeEntitySchema = defineEntity({
  name: 'SysNoticeEntity',
  tableName: 'sys_notice',
  extends: BaseEntity,
  properties: {
    noticeTitle: p.string(),
    noticeType: p.enum(NoticeTypeEnumValues),
    noticeContent: p.text(),
    /** 发布状态，默认正常 */
    status: p.enum(NoticeStatusEnumValues).default(NoticeStatusEnum.NORMAL),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
  },
})

export class SysNoticeEntity extends SysNoticeEntitySchema.class {}

SysNoticeEntitySchema.setClass(SysNoticeEntity)
