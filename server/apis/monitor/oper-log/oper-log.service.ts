import type { FindMonitorOperLogDetailReqDto, FindMonitorOperLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { serialize } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysOperLogEntity } from '~db/entities'
import { ErrorEnum } from '~server/enums'

@Injectable()
export class MonitorOperLogService {
  constructor(
    private em: EntityManager,
  ) {}

  async findPage(dto: FindMonitorOperLogPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysOperLogEntity, this.buildFilter(rest), {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { operateTime: 'desc' },
    })

    return {
      page,
      pageSize,
      data: data.map(item => serialize(item)),
      total,
    }
  }

  async findList(dto: FindMonitorOperLogPageReqDto) {
    const { page: _page, pageSize: _pageSize, ...rest } = dto

    return this.em.find(SysOperLogEntity, this.buildFilter(rest), {
      orderBy: { operateTime: 'desc' },
    })
  }

  async findOne(dto: FindMonitorOperLogDetailReqDto) {
    const record = await this.em.findOne(SysOperLogEntity, {
      id: { $eq: dto.id },
    })

    if (!record) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.OPER_LOG_NOT_FOUND_ERROR))
    }

    return serialize(record)
  }

  async remove(dto: RemoveReqDto) {
    await this.em.nativeDelete(SysOperLogEntity, {
      id: { $in: dto.ids },
    })
  }

  async clear() {
    await this.em.nativeDelete(SysOperLogEntity, {})
  }

  private buildFilter(rest: Omit<FindMonitorOperLogPageReqDto, 'page' | 'pageSize'>) {
    return {
      $and: [
        {
          title: rest.title
            ? { $like: `%${rest.title}%` }
            : {},
          operName: rest.operName
            ? { $like: `%${rest.operName}%` }
            : {},
          businessType: rest.businessType
            ? { $eq: rest.businessType }
            : {},
          operateTime: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
      ],
    }
  }
}
