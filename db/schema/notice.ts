import { datetime, index, mysqlTable, text, uniqueIndex, varchar } from 'drizzle-orm/mysql-core'
import { NoticeStatusEnum, NoticeStatusEnumValues, NoticeTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysNotice = mysqlTable('sys_notice', {
  ...baseColumns(),
  noticeTitle: varchar('notice_title', { length: 255 }).notNull(),
  noticeType: enumColumn('notice_type', NoticeTypeEnumValues).notNull(),
  noticeContent: text('notice_content').notNull(),
  status: enumColumn('status', NoticeStatusEnumValues).notNull().default(NoticeStatusEnum.NORMAL),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
})

export const sysNoticeRead = mysqlTable('sys_notice_read', {
  ...baseColumns(),
  userId: varchar('user_id', { length: 255 }).notNull(),
  noticeId: varchar('notice_id', { length: 255 }).notNull(),
  readAt: datetime('read_at', { mode: 'date' }).notNull().$defaultFn(() => new Date()),
}, t => [
  index('sys_notice_read_user_id_index').on(t.userId),
  index('sys_notice_read_notice_id_index').on(t.noticeId),
  uniqueIndex('sys_notice_read_user_id_notice_id_unique').on(t.userId, t.noticeId),
])

export type SysNotice = typeof sysNotice.$inferSelect
export type NewSysNotice = typeof sysNotice.$inferInsert
export type SysNoticeRead = typeof sysNoticeRead.$inferSelect
export type NewSysNoticeRead = typeof sysNoticeRead.$inferInsert
