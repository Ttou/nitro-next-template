import type { FindMonitorLoginLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { serialize } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysLoginLogEntity } from '~db/entities'
import { parseUserAgent } from '~shared/dtos'

@Injectable()
export class MonitorLoginLogService {
  constructor(
    private em: EntityManager,
  ) {}

  async findPage(dto: FindMonitorLoginLogPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysLoginLogEntity, this.buildFilter(rest), {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { operateTime: 'desc' },
    })

    // 必须先转换为普通对象，否则实体上的循环引用会导致序列化报错
    const serializedData = data.map(item => ({
      ...serialize(item),
      userAgentParsed: parseUserAgent(item.userAgent),
    }))

    return {
      page,
      pageSize,
      data: serializedData,
      total,
    }
  }

  async findList(dto: FindMonitorLoginLogPageReqDto) {
    const { page: _page, pageSize: _pageSize, ...rest } = dto

    return this.em.find(SysLoginLogEntity, this.buildFilter(rest), {
      orderBy: { operateTime: 'desc' },
    })
  }

  async remove(dto: RemoveReqDto) {
    await this.em.nativeDelete(SysLoginLogEntity, { id: { $in: dto.ids } })
  }

  async clear() {
    await this.em.nativeDelete(SysLoginLogEntity, {})
  }

  private buildFilter(rest: Omit<FindMonitorLoginLogPageReqDto, 'page' | 'pageSize'>) {
    return {
      $and: [
        {
          userName: rest.userName
            ? { $like: `%${rest.userName}%` }
            : {},
          operateTime: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
      ],
    }
  }
}
