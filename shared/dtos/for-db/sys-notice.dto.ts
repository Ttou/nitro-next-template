import type { SysNoticeEntity } from '~db/entities/sys-notice.entity'
import type { EntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { NoticeStatusEnumValues, NoticeTypeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base.dto'

/**
 * 系统通知公告
 */
export const sysNoticeEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  noticeTitle: z.string().describe('公告标题'),
  noticeType: enumField(NoticeTypeEnumValues).describe('公告类型'),
  noticeContent: z.string().describe('公告内容'),
  status: enumField(NoticeStatusEnumValues).describe('状态'),
  isDelete: enumField(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullish().describe('备注'),
}), { id: 'SysNoticeEntityDto' })) satisfies EntityDtoSchema<SysNoticeEntity>))

export type SysNoticeEntityDto = z.infer<ReturnType<typeof sysNoticeEntitySchema>>
