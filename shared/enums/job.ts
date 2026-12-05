/**
 * 定时任务执行方式与执行结果。
 */
import { Enum } from 'enum-plus'

export const JobTriggerTypeEnum = Enum({
  AUTO: { label: '自动', value: 'auto' },
  MANUAL: { label: '手动', value: 'manual' },
} as const)

export const JobTriggerTypeEnumValues = JobTriggerTypeEnum.values

export type IJobTriggerTypeEnumValue = typeof JobTriggerTypeEnum.valueType

export const JobRunStatusEnum = Enum({
  SUCCESS: { label: '成功', value: 'success' },
  FAIL: { label: '失败', value: 'fail' },
} as const)

export const JobRunStatusEnumValues = JobRunStatusEnum.values

export type IJobRunStatusEnumValue = typeof JobRunStatusEnum.valueType
