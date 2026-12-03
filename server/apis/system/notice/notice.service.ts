import type { Database } from '~db/database'
import type { CreateSystemNoticeReqDto, FindSystemNoticePageReqDto, RemoveReqDto, UpdateSystemNoticeReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, desc, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { sysNotice } from '~db/schema'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { NoticeStatusEnum, YesOrNoEnum } from '~shared/enums'
import { NoticeStreamService } from './notice-stream.service'

/**
 * 系统通知公告服务：公告写入后向 SSE 通道发布变更信号，
 * 让订阅端感知刷新（信号不含公告内容）
 */
@Injectable()
export class SystemNoticeService {
  constructor(
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private noticeStreamService: NoticeStreamService,
  ) {}

  /** 新建公告（默认正常状态），入库后推送 created 信号 */
  async create(dto: CreateSystemNoticeReqDto) {
    await this.db
      .insert(sysNotice)
      .values({
        ...dto,
        status: dto.status ?? NoticeStatusEnum.NORMAL,
        createBy: this.contextService.getCurrentUser().userName,
      })

    await this.noticeStreamService.publish('created')
  }

  /** 分页查询公告，按创建时间倒序 */
  async findPage(dto: FindSystemNoticePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where = and(
      rest.noticeTitle
        ? like(sysNotice.noticeTitle, `%${rest.noticeTitle}%`)
        : undefined,
      rest.noticeType
        ? eq(sysNotice.noticeType, rest.noticeType)
        : undefined,
      rest.status
        ? eq(sysNotice.status, rest.status)
        : undefined,
      rest.beginTime
        ? and(gte(sysNotice.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysNotice.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysNotice)
        .where(where)
        .orderBy(desc(sysNotice.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysNotice)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 软删除公告并推送 removed 信号 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysNotice.id })
      .from(sysNotice)
      .where(and(
        inArray(sysNotice.id, ids),
        eq(sysNotice.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    await this.db
      .update(sysNotice)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysNotice.id, oldRecords.map(item => item.id)))

    await this.noticeStreamService.publish('removed')
  }

  /** 局部更新公告并推送 updated 信号 */
  async update(dto: UpdateSystemNoticeReqDto) {
    const { id, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysNotice.id })
      .from(sysNotice)
      .where(and(
        eq(sysNotice.id, id),
        eq(sysNotice.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.NOTICE_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysNotice)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysNotice.id, id))

    await this.noticeStreamService.publish('updated')
  }
}
