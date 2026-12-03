import type { Database } from '~db/database'
/**
 * 操作日志服务：条件过滤查询、详情查看与批量清理。
 */
import type { FindMonitorOperLogDetailReqDto, FindMonitorOperLogPageReqDto, RemoveReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, desc, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { sysOperLog } from '~db/schema'
import { ErrorEnum } from '~server/enums'

/** 操作日志查询与清理 */
@Injectable()
export class MonitorOperLogService {
  constructor(
    @InjectDrizzle() private db: Database,
  ) {}

  /** 分页查询操作日志 */
  async findPage(dto: FindMonitorOperLogPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where = this.buildFilter(rest)

    const [data, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysOperLog)
        .where(where)
        .orderBy(desc(sysOperLog.operateTime))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysOperLog)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 导出用全量查询，忽略分页参数 */
  async findList(dto: FindMonitorOperLogPageReqDto) {
    const { page: _page, pageSize: _pageSize, ...rest } = dto

    return await this.db
      .select()
      .from(sysOperLog)
      .where(this.buildFilter(rest))
      .orderBy(desc(sysOperLog.operateTime))
  }

  /** 按 ID 查询单条详情，不存在时抛业务错误 */
  async findOne(dto: FindMonitorOperLogDetailReqDto) {
    const [record] = await this.db
      .select()
      .from(sysOperLog)
      .where(eq(sysOperLog.id, dto.id))
      .limit(1)

    if (!record) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.OPER_LOG_NOT_FOUND_ERROR))
    }

    return record
  }

  /** 按 ID 批量物理删除操作日志 */
  async remove(dto: RemoveReqDto) {
    await this.db
      .delete(sysOperLog)
      .where(inArray(sysOperLog.id, dto.ids))
  }

  /** 清空全部操作日志 */
  async clear() {
    await this.db.delete(sysOperLog)
  }

  private buildFilter(rest: Omit<FindMonitorOperLogPageReqDto, 'page' | 'pageSize'>) {
    return and(
      rest.title
        ? like(sysOperLog.title, `%${rest.title}%`)
        : undefined,
      rest.operName
        ? like(sysOperLog.operName, `%${rest.operName}%`)
        : undefined,
      rest.businessType
        ? eq(sysOperLog.businessType, rest.businessType)
        : undefined,
      rest.beginTime
        ? and(gte(sysOperLog.operateTime, new Date(rest.beginTime)), rest.endTime
            ? lte(sysOperLog.operateTime, new Date(rest.endTime))
            : undefined)
        : undefined,
    )
  }
}
