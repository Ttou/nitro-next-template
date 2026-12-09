import type { CreateSystemNoticeReqDto, FindSystemNoticePageReqDto, RemoveReqDto, UpdateSystemNoticeReqDto } from '~shared/dtos'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysNoticeEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'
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
    private em: EntityManager,
    private contextService: ContextService,
    private noticeStreamService: NoticeStreamService,
  ) {}

  /** 新建公告（默认正常状态），入库后推送 created 信号 */
  async create(dto: CreateSystemNoticeReqDto) {
    const newRecord = this.em.create(SysNoticeEntity, {
      ...dto,
      status: dto.status ?? NoticeStatusEnum.NORMAL,
    })
    this.contextService.bindCurrentUserToEntity(newRecord, 'create')

    await this.em.persist(newRecord).flush()

    await this.noticeStreamService.publish('created')
  }

  /** 分页查询公告，按创建时间倒序 */
  async findPage(dto: FindSystemNoticePageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysNoticeEntity, {
      $and: [
        {
          noticeTitle: rest.noticeTitle
            ? { $like: `%${rest.noticeTitle}%` }
            : {},
        },
        {
          noticeType: rest.noticeType
            ? { $eq: rest.noticeType }
            : {},
        },
        {
          status: rest.status
            ? { $eq: rest.status }
            : {},
        },
        {
          createdAt: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { createdAt: 'desc' },
    })

    return { page, pageSize, data, total }
  }

  /** 软删除公告并推送 removed 信号 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysNoticeEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()

    await this.noticeStreamService.publish('removed')
  }

  /** 局部更新公告并推送 updated 信号 */
  async update(dto: UpdateSystemNoticeReqDto) {
    const { id, ...rest } = dto

    const oldRecord = await this.em.findOne(SysNoticeEntity, {
      id: { $eq: id },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.NOTICE_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()

    await this.noticeStreamService.publish('updated')
  }
}
