import type { Database } from '~db/database'
/**
 * 登录日志服务：条件过滤查询、导出与批量清理。
 */
import type { FindMonitorLoginLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, desc, gte, inArray, like, lte } from 'drizzle-orm'
import { sysLoginLog } from '~db/schema'
import { parseUserAgent } from '~shared/dtos'

/** 登录日志查询与清理 */
@Injectable()
export class MonitorLoginLogService {
  constructor(
    @InjectDrizzle() private db: Database,
  ) {}

  /** 分页查询登录日志，并为每行附加解析后的 User-Agent 信息 */
  async findPage(dto: FindMonitorLoginLogPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where = this.buildFilter(rest)

    const [data, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysLoginLog)
        .where(where)
        .orderBy(desc(sysLoginLog.operateTime))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysLoginLog)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data: data.map(item => ({
        ...item,
        userAgentParsed: parseUserAgent(item.userAgent),
      })),
      total: totalRow?.value ?? 0,
    }
  }

  /** 导出用全量查询，忽略分页参数 */
  async findList(dto: FindMonitorLoginLogPageReqDto) {
    const { page: _page, pageSize: _pageSize, ...rest } = dto

    return await this.db
      .select()
      .from(sysLoginLog)
      .where(this.buildFilter(rest))
      .orderBy(desc(sysLoginLog.operateTime))
  }

  /** 按 ID 批量物理删除登录日志 */
  async remove(dto: RemoveReqDto) {
    await this.db
      .delete(sysLoginLog)
      .where(inArray(sysLoginLog.id, dto.ids))
  }

  /** 清空全部登录日志 */
  async clear() {
    await this.db.delete(sysLoginLog)
  }

  private buildFilter(rest: Omit<FindMonitorLoginLogPageReqDto, 'page' | 'pageSize'>) {
    return and(
      rest.userName
        ? like(sysLoginLog.userName, `%${rest.userName}%`)
        : undefined,
      rest.beginTime
        ? and(gte(sysLoginLog.operateTime, new Date(rest.beginTime)), rest.endTime
            ? lte(sysLoginLog.operateTime, new Date(rest.endTime))
            : undefined)
        : undefined,
    )
  }
}
