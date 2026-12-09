import { Enum } from 'enum-plus'

/**
 * 定时任务执行方式
 */
export const JobTriggerTypeEnum = Enum({
  AUTO: { label: '自动', value: 'auto' },
  MANUAL: { label: '手动', value: 'manual' },
} as const)

export const JobTriggerTypeEnumValues = JobTriggerTypeEnum.values

export type IJobTriggerTypeEnum = typeof JobTriggerTypeEnum.valueType

/**
 * 定时任务执行结果
 */
export const JobRunStatusEnum = Enum({
  SUCCESS: { label: '成功', value: 'success' },
  FAIL: { label: '失败', value: 'fail' },
} as const)

export const JobRunStatusEnumValues = JobRunStatusEnum.values

export type IJobRunStatusEnum = typeof JobRunStatusEnum.valueType
