import { defineEntity, p } from '@mikro-orm/core'
import { NoticeStatusEnum, NoticeStatusEnumValues, NoticeTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { BaseEntity } from './base.entity.ts'

const SysNoticeEntitySchema = defineEntity({
  name: 'SysNoticeEntity',
  tableName: 'sys_notice',
  extends: BaseEntity,
  properties: {
    noticeTitle: p.string(),
    noticeType: p.enum(NoticeTypeEnumValues),
    noticeContent: p.text(),
    status: p.enum(NoticeStatusEnumValues).default(NoticeStatusEnum.NORMAL),
    isDelete: p.enum(YesOrNoEnumValues).default(YesOrNoEnum.NO),
    remark: p.string().nullable(),
  },
})

export class SysNoticeEntity extends SysNoticeEntitySchema.class {}

SysNoticeEntitySchema.setClass(SysNoticeEntity)
