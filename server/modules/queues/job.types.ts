import type { IJobTriggerTypeEnum } from '~shared/enums'

/** 定时任务队列的数据载荷 */
export interface IJobQueueData {
  jobId: string
  triggerType: IJobTriggerTypeEnum
  /** 手动触发时的操作人 */
  triggerBy?: string
}
