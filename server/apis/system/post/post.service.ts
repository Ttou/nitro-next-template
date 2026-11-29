import type { CreateSystemPostReqDto, FindSystemPostPageReqDto, RemoveReqDto, UpdateSystemPostReqDto } from '~shared/dtos'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysPostEntity, SysUserEntity } from '~db/entities'
import { ContextService } from '~server/context'
import { ErrorEnum } from '~server/enums'
import { YesOrNoEnum } from '~shared/enums'

@Injectable()
export class SystemPostService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
  ) {}

  async create(dto: CreateSystemPostReqDto) {
    const { postKey } = dto

    const oldRecord = await this.em.findOne(SysPostEntity, {
      postKey: { $eq: postKey },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_EXIST_ERROR))
    }

    const newRecord = this.em.create(SysPostEntity, {
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(newRecord, 'create')

    await this.em.persist(newRecord).flush()
  }

  async findPage(dto: FindSystemPostPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysPostEntity, {
      $and: [
        {
          postName: rest.postName
            ? { $like: `%${rest.postName}%` }
            : {},
        },
        {
          postKey: rest.postKey
            ? { $like: `%${rest.postKey}%` }
            : {},
        },
        {
          isAvailable: rest.isAvailable
            ? { $eq: rest.isAvailable }
            : {},
        },
        {
          createdAt: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
        { isDelete: { $eq: YesOrNoEnum.NO } },
      ],
    }, { limit: pageSize, offset: (page - 1) * pageSize })

    return { page, pageSize, data, total }
  }

  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysPostEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const userCount = await this.em.count(SysUserEntity, {
      posts: { id: { $in: oldRecords.map(item => item.id) } },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (userCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_IN_USE_ERROR))
    }

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
  }

  async update(dto: UpdateSystemPostReqDto) {
    const { id, postKey, ...rest } = dto

    const oldRecord = await this.em.findOne(SysPostEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          postKey: { $eq: postKey },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }
}
