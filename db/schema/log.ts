import { datetime, index, int, mysqlTable, text, varchar } from 'drizzle-orm/mysql-core'
import { MailStatusEnumValues, MailTypeEnumValues, OperLogBusinessTypeEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysLoginLog = mysqlTable('sys_login_log', {
  id: varchar('id', { length: 36 }).primaryKey().$defaultFn(() => generateId()),
  ip: varchar('ip', { length: 255 }).notNull(),
  location: varchar('location', { length: 255 }).notNull(),
  userName: varchar('user_name', { length: 255 }).notNull(),
  userAgent: text('user_agent').notNull(),
  status: int('status').notNull(),
  errorMsg: text('error_msg'),
  operateTime: datetime('operate_time', { mode: 'date' }).notNull(),
  costTime: int('cost_time').notNull(),
}, t => [
  index('sys_login_log_operate_time_index').on(t.operateTime),
])

export const sysOperLog = mysqlTable('sys_oper_log', {
  id: varchar('id', { length: 36 }).primaryKey().$defaultFn(() => generateId()),
  title: varchar('title', { length: 255 }).notNull(),
  businessType: enumColumn('business_type', OperLogBusinessTypeEnumValues).notNull(),
  method: varchar('method', { length: 255 }).notNull(),
  requestMethod: varchar('request_method', { length: 255 }).notNull(),
  operName: varchar('oper_name', { length: 255 }).notNull(),
  operUrl: varchar('oper_url', { length: 255 }).notNull(),
  operIp: varchar('oper_ip', { length: 255 }).notNull(),
  location: varchar('location', { length: 255 }).notNull(),
  operParam: text('oper_param'),
  status: int('status').notNull(),
  errorMsg: text('error_msg'),
  operateTime: datetime('operate_time', { mode: 'date' }).notNull(),
  costTime: int('cost_time').notNull(),
}, t => [
  index('sys_oper_log_operate_time_index').on(t.operateTime),
])

export const sysMailLog = mysqlTable('sys_mail_log', {
  ...baseColumns(),
  mailType: enumColumn('mail_type', MailTypeEnumValues).notNull(),
  toAddress: text('to_address').notNull(),
  ccAddress: text('cc_address'),
  bccAddress: text('bcc_address'),
  subject: varchar('subject', { length: 255 }),
  template: varchar('template', { length: 255 }).notNull(),
  status: enumColumn('status', MailStatusEnumValues).notNull(),
  attempts: int('attempts').notNull().default(0),
  messageId: varchar('message_id', { length: 255 }),
  providerMessageId: varchar('provider_message_id', { length: 255 }),
  errorMsg: text('error_msg'),
  bizType: varchar('biz_type', { length: 255 }),
  bizId: varchar('biz_id', { length: 255 }),
  sentAt: datetime('sent_at', { mode: 'date' }),
}, t => [
  index('sys_mail_log_mail_type_index').on(t.mailType),
  index('sys_mail_log_status_index').on(t.status),
  index('sys_mail_log_created_at_index').on(t.createdAt),
])

export type SysLoginLog = typeof sysLoginLog.$inferSelect
export type NewSysLoginLog = typeof sysLoginLog.$inferInsert
export type SysOperLog = typeof sysOperLog.$inferSelect
export type NewSysOperLog = typeof sysOperLog.$inferInsert
export type SysMailLog = typeof sysMailLog.$inferSelect
export type NewSysMailLog = typeof sysMailLog.$inferInsert
