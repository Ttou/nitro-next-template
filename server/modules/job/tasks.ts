/**
 * 内置任务注册表
 *
 * 新增可调度任务时在此登记：`jobKey` 落库后不可修改，`run` 在 Worker 内执行。
 */
import { sweepStorageOrphans } from '~server/modules/storage/storage-orphan'

export interface JobTaskDefinition {
  /** 任务处理器标识，对应 sys_job.jobKey */
  key: string
  /** 展示名称 */
  label: string
  run: () => Promise<unknown>
}

export const JOB_TASKS: JobTaskDefinition[] = [
  {
    key: 'storage-orphan-sweep',
    label: '孤儿文件清理',
    run: sweepStorageOrphans,
  },
]

export function findJobTask(key: string) {
  return JOB_TASKS.find(task => task.key === key)
}

/** 表单可选的任务处理器 */
export function jobTaskOptions() {
  return JOB_TASKS.map(task => ({
    jobKey: task.key,
    jobName: task.label,
  }))
}
