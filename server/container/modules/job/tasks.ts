import { StorageOrphanService } from '~server/container/modules/storage/storage-orphan'
import { resolve } from '~server/container/registry'

/**
 * 内置任务注册表
 *
 * 新增可调度任务时在此登记：`jobKey` 落库后不可修改，`run` 在 Worker 内执行。
 */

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
    // 延迟到执行期再解析组件：模块在启动期加载，早于容器初始化
    run: () => resolve(StorageOrphanService).sweep(),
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
