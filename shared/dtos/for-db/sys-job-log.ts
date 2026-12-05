import type { SysJobLog } from '~db/schema'
import type { IEntityDtoSchema } from './entity-constraint'
import { z } from 'zod'
import { JobRunStatusEnumValues, JobTriggerTypeEnumValues } from '~shared/enums'
import { dateTimeField, defineSchema, enumField, lazySchema } from '~shared/utils'

/**
 * 定时任务执行日志
 */
export const sysJobLogEntitySchema = lazySchema(() => ((defineSchema(z.object({
  id: z.string().describe('主键'),
  jobId: z.string().describe('任务ID'),
  jobName: z.string().describe('任务名称'),
  jobKey: z.string().describe('任务处理器'),
  triggerType: enumField(JobTriggerTypeEnumValues).describe('执行方式'),
  status: enumField(JobRunStatusEnumValues).describe('执行状态'),
  message: z.string().nullish().describe('执行结果'),
  errorMsg: z.string().nullish().describe('失败信息'),
  triggerBy: z.string().nullish().describe('触发人'),
  startedAt: dateTimeField('开始时间'),
  endedAt: dateTimeField('结束时间').nullish(),
  costTime: z.number().describe('耗时（毫秒）'),
}), { id: 'ISysJobLogEntityDto' })) satisfies IEntityDtoSchema<SysJobLog>))

export type ISysJobLogEntityDto = z.infer<ReturnType<typeof sysJobLogEntitySchema>>
