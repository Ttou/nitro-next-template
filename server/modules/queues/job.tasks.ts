import { Injectable } from '@nestjs/common'
import { StorageOrphanService } from './storage-orphan.service'

/** 可调度的内置任务处理器选项 */
export interface IJobTaskOption {
  jobKey: string
  jobName: string
}

/** 内置任务处理器标识：落库后不可修改 */
const STORAGE_ORPHAN_SWEEP = 'storage-orphan-sweep'

/**
 * 内置任务注册表
 *
 * 新增可调度任务时在此登记：`jobKey` 落库后不可修改，`run` 在队列 Worker 内执行。
 */
@Injectable()
export class JobTaskService {
  constructor(
    private readonly storageOrphanService: StorageOrphanService,
  ) {}

  /** 表单可选的任务处理器 */
  list(): IJobTaskOption[] {
    return [
      {
        jobKey: STORAGE_ORPHAN_SWEEP,
        jobName: '孤儿文件清理',
      },
    ]
  }

  /** 判断处理器是否已注册 */
  has(jobKey: string) {
    return this.list().some(task => task.jobKey === jobKey)
  }

  /** 执行任务处理器 */
  async run(jobKey: string) {
    switch (jobKey) {
      case STORAGE_ORPHAN_SWEEP:
        return await this.storageOrphanService.sweep()
      default:
        throw new Error(`未注册的定时任务处理器：${jobKey}`)
    }
  }
}
