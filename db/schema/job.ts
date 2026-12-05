import { datetime, foreignKey, index, int, mysqlTable, text, varchar } from 'drizzle-orm/mysql-core'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues, YesOrNoEnum, YesOrNoEnumValues } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'
import { baseColumns, enumColumn } from './base.ts'

export const sysJob = mysqlTable('sys_job', {
  ...baseColumns(),
  jobName: varchar('job_name', { length: 255 }).notNull(),
  /** 任务处理器标识，对应 server/modules/job/tasks.ts 中的注册项 */
  jobKey: varchar('job_key', { length: 255 }).notNull(),
  cronExpression: varchar('cron_expression', { length: 255 }).notNull(),
  isAvailable: enumColumn('is_available', YesOrNoEnumValues).notNull(),
  isDelete: enumColumn('is_delete', YesOrNoEnumValues).notNull().default(YesOrNoEnum.NO),
  remark: varchar('remark', { length: 255 }),
}, t => [
  index('sys_job_job_key_index').on(t.jobKey),
  // 列表按「未删除 + 创建时间倒序」分页
  index('sys_job_is_delete_created_at_index').on(t.isDelete, t.createdAt),
])

export const sysJobLog = mysqlTable('sys_job_log', {
  id: varchar('id', { length: 36 }).primaryKey().$defaultFn(() => generateId()),
  jobId: varchar('job_id', { length: 36 }).notNull(),
  jobName: varchar('job_name', { length: 255 }).notNull(),
  jobKey: varchar('job_key', { length: 255 }).notNull(),
  triggerType: enumColumn('trigger_type', JobTriggerTypeEnumValues).notNull(),
  status: enumColumn('status', JobRunStatusEnumValues).notNull(),
  /** 执行结果摘要（JSON 文本），成功时写入 */
  message: text('message'),
  /** 失败堆栈，失败时写入 */
  errorMsg: text('error_msg'),
  /** 手动触发时的操作人，自动调度为空 */
  triggerBy: varchar('trigger_by', { length: 255 }),
  startedAt: datetime('started_at', { mode: 'date' }).notNull(),
  endedAt: datetime('ended_at', { mode: 'date' }),
  costTime: int('cost_time').notNull(),
}, t => [
  index('sys_job_log_job_id_index').on(t.jobId),
  index('sys_job_log_started_at_index').on(t.startedAt),
  foreignKey({
    name: 'sys_job_log_job_id_foreign',
    columns: [t.jobId],
    foreignColumns: [sysJob.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

export type SysJob = typeof sysJob.$inferSelect
export type NewSysJob = typeof sysJob.$inferInsert
export type SysJobLog = typeof sysJobLog.$inferSelect
export type NewSysJobLog = typeof sysJobLog.$inferInsert
