import type { SysJob } from '~db/schema'
import type { EntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { YesOrNoEnumValues } from '~shared/enums'
import { dateTimeField, defineSchema, enumField, lazySchema } from '~shared/utils'
import { baseEntitySchema } from './base.dto'

/**
 * 定时任务
 *
 * `nextRunAt` 为读取时按 Cron 表达式计算的派生字段，不落库
 */
export const sysJobEntitySchema = lazySchema(() => ((defineSchema(baseEntitySchema().extend({
  jobName: z.string().describe('任务名称'),
  jobKey: z.string().describe('任务处理器'),
  cronExpression: z.string().describe('Cron 表达式'),
  isAvailable: enumField(YesOrNoEnumValues).describe('是否启用'),
  isDelete: enumField(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullish().describe('备注'),
  nextRunAt: dateTimeField('下次执行时间').nullish(),
}), { id: 'SysJobEntityDto' })) satisfies EntityDtoSchema<SysJob>))

export type SysJobEntityDto = z.infer<ReturnType<typeof sysJobEntitySchema>>
