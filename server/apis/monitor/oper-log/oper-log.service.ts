/**
 * 操作日志服务：条件过滤查询、详情查看与批量清理。
 */
import type { FindMonitorOperLogDetailReqDto, FindMonitorOperLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { serialize } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysOperLogEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'

/** 操作日志查询与清理 */
@Injectable()
export class MonitorOperLogService {
  constructor(
    private em: EntityManager,
  ) {}

  /** 分页查询操作日志，实体需先序列化后再返回 */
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

  /** 导出用全量查询，忽略分页参数 */
  async findList(dto: FindMonitorOperLogPageReqDto) {
    const { page: _page, pageSize: _pageSize, ...rest } = dto

    return this.em.find(SysOperLogEntity, this.buildFilter(rest), {
      orderBy: { operateTime: 'desc' },
    })
  }

  /** 按 ID 查询单条详情，不存在时抛业务错误 */
  async findOne(dto: FindMonitorOperLogDetailReqDto) {
    const record = await this.em.findOne(SysOperLogEntity, {
      id: { $eq: dto.id },
    })

    if (!record) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.OPER_LOG_NOT_FOUND_ERROR))
    }

    return serialize(record)
  }

  /** 按 ID 批量物理删除操作日志 */
  async remove(dto: RemoveReqDto) {
    await this.em.nativeDelete(SysOperLogEntity, {
      id: { $in: dto.ids },
    })
  }

  /** 清空全部操作日志 */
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
