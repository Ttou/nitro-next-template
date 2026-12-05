import type { Database } from '~server/core/database'
import type { IJobRunStatusEnumValue, IJobTriggerTypeEnumValue } from '~shared/enums'
import { sysJobLog } from '~db/schema'
import { Component } from '~server/container/component'

export interface IWriteJobLogInput {
  jobId: string
  jobName: string
  jobKey: string
  triggerType: IJobTriggerTypeEnumValue
  status: IJobRunStatusEnumValue
  triggerBy?: string
  startedAt: Date
  endedAt: Date
  costTime: number
  message?: string
  errorMsg?: string
}

/** 任务执行记录：由 Worker 在任务结束后写入 */
export class JobLogService extends Component<{ db: Database }> {
  static override readonly key = 'jobLog'
  static override readonly order = 340

  /** 写入一条执行记录，由 Worker 在任务结束后调用 */
  async write(input: IWriteJobLogInput) {
    await this.deps.db.client.insert(sysJobLog).values(input)
  }
}
