/**
 * 登录日志服务：条件过滤查询、导出与批量清理。
 */
import type { FindMonitorLoginLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { serialize } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { Injectable } from '@nestjs/common'
import { SysLoginLogEntity } from '~db/entities'
import { parseUserAgent } from '~shared/dtos'

/** 登录日志查询与清理 */
@Injectable()
export class MonitorLoginLogService {
  constructor(
    private em: EntityManager,
  ) {}

  /** 分页查询登录日志，并为每行附加解析后的 User-Agent 信息 */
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

  /** 导出用全量查询，忽略分页参数 */
  async findList(dto: FindMonitorLoginLogPageReqDto) {
    const { page: _page, pageSize: _pageSize, ...rest } = dto

    return this.em.find(SysLoginLogEntity, this.buildFilter(rest), {
      orderBy: { operateTime: 'desc' },
    })
  }

  /** 按 ID 批量物理删除登录日志 */
  async remove(dto: RemoveReqDto) {
    await this.em.nativeDelete(SysLoginLogEntity, {
      id: { $in: dto.ids },
    })
  }

  /** 清空全部登录日志 */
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
