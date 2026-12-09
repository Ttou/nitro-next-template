import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemPostReqDto, FindSystemPostPageReqDto, RemoveReqDto, UpdateSystemPostReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemPostSerDto } from './post.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysPostEntity, SysUserEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 系统岗位服务：维护岗位数据，删除前校验是否仍被用户引用
 */
@Injectable()
export class SystemPostService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 新建岗位；postKey 已存在（含软删除记录）时抛错 */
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
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    }, { limit: pageSize, offset: (page - 1) * pageSize })

    return { page, pageSize, data, total }
  }

  /** 软删除岗位，仍被用户引用时拒绝 */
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
      posts: {
        id: {
          $in: oldRecords.map(item => item.id),
        },
      },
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

  /**
   * 逐行导入岗位，postKey 冲突的行跳过
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemPostSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []

    for (const [index, item] of data.entries()) {
      const oldRecord = await this.em.findOne(SysPostEntity, {
        postKey: { $eq: item.postKey },
      })

      if (oldRecord) {
        items.push(createImportFailure(index, '岗位标识已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(SysPostEntity, {
            postKey: item.postKey,
            postName: item.postName,
            isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
            remark: item.remark,
          })
          this.contextService.bindCurrentUserToEntity(newRecord, 'create')
          await em.persist(newRecord).flush()
        })
      }
      catch (error) {
        items.push(createImportFailure(
          index,
          getUniqueConstraintMessage(error) ?? (error instanceof Error
            ? error.message
            : '写入失败'),
          item,
        ))
        fail++
      }
    }

    return { success: data.length - fail, fail, items }
  }
}
