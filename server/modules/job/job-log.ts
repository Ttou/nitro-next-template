import type { IJobRunStatusEnum, IJobTriggerTypeEnum } from '~shared/enums'
import { sysJobLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'

export interface WriteJobLogInput {
  jobId: string
  jobName: string
  jobKey: string
  triggerType: IJobTriggerTypeEnum
  status: IJobRunStatusEnum
  triggerBy?: string
  startedAt: Date
  endedAt: Date
  costTime: number
  message?: string
  errorMsg?: string
}

/** 写入一条执行记录，由 Worker 在任务结束后调用 */
export async function writeJobLog(input: WriteJobLogInput) {
  await resolve(Database).client.insert(sysJobLog).values(input)
}
