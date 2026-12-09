import type { IJobRunStatusEnum, IJobTriggerTypeEnum } from '~shared/enums'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysJobLogEntity } from '~db/entities/sys-job-log.entity'

export interface IWriteJobRunLogInput {
  jobId: string
  jobName: string
  jobKey: string
  triggerType: IJobTriggerTypeEnum
  status: IJobRunStatusEnum
  triggerBy?: string | null
  startedAt: Date
  endedAt: Date
  costTime: number
  message?: string | null
  errorMsg?: string | null
}

/** 任务执行记录：由 Worker 在任务结束后写入 */
@Injectable()
export class JobRunLogService {
  constructor(private readonly em: EntityManager) {}

  async write(input: IWriteJobRunLogInput) {
    const em = this.em.fork()
    const log = em.create(SysJobLogEntity, input)

    await em.persist(log).flush()
  }
}
