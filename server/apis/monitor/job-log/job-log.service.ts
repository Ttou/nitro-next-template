import type { FindMonitorJobLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysJobLogEntity } from '~db/entities'

/**
 * 调度日志服务：按任务、执行方式、状态与时间范围分页查询，并支持批量删除与清空。
 */
@Injectable()
export class MonitorJobLogService {
  constructor(
    private em: EntityManager,
  ) {}

  /** 分页查询调度日志 */
  async findPage(dto: FindMonitorJobLogPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysJobLogEntity, {
      $and: [
        {
          jobName: rest.jobName
            ? { $like: `%${rest.jobName}%` }
            : {},
          jobKey: rest.jobKey
            ? { $like: `%${rest.jobKey}%` }
            : {},
          triggerType: rest.triggerType
            ? { $eq: rest.triggerType }
            : {},
          status: rest.status
            ? { $eq: rest.status }
            : {},
          startedAt: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { startedAt: 'desc' },
    })

    return { page, pageSize, data, total }
  }

  /** 按 ID 批量物理删除调度日志 */
  async remove(dto: RemoveReqDto) {
    await this.em.nativeDelete(SysJobLogEntity, {
      id: { $in: dto.ids },
    })
  }

  /** 清空全部调度日志 */
  async clear() {
    await this.em.nativeDelete(SysJobLogEntity, {})
  }
}
