import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemDictTypeReqDto, FindSystemDictDetailByKeyReqDto, FindSystemDictTypePageReqDto, RemoveReqDto, UpdateSystemDictTypeReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDictTypeSerDto } from './type.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDictDataEntity, SysDictTypeEntity } from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ErrorEnum, systemDictCacheKey } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 字典类型服务：维护字典分类，删除时会级联软删除该类型下的全部字典数据
 */
@Injectable()
export class SystemDictTypeService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private cacheService: CacheService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 新建字典类型；dictType 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemDictTypeReqDto) {
    const { dictType } = dto

    const oldRecord = await this.em.findOne(SysDictTypeEntity, {
      dictType: { $eq: dictType },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_TYPE_EXIST_ERROR))
    }

    const config = this.em.create(SysDictTypeEntity, {
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(config, 'create')

    await this.em.persist(config).flush()
  }

  /** 仅返回该类型下启用且未删除的字典项，结果会被接口层缓存 */
  async findByKey(dto: FindSystemDictDetailByKeyReqDto) {
    const result = await this.em.findAll(SysDictDataEntity, {
      where: {
        dictType: { $eq: dto.dictType },
        isAvailable: { $eq: YesOrNoEnum.YES },
        isDelete: { $eq: YesOrNoEnum.NO },
      },
    })

    return result
  }

  async findPage(dto: FindSystemDictTypePageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysDictTypeEntity, {
      $and: [
        {
          dictName: rest.dictName
            ? { $like: `%${rest.dictName}%` }
            : {},
        },
        {
          dictType: rest.dictType
            ? { $like: `%${rest.dictType}%` }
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

  /** 删除字典类型并级联软删除其下字典数据，同时清除这些类型的缓存 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldDictTypeRecords = await this.em.find(SysDictTypeEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldDictTypeRecords.length === 0) {
      return
    }

    const dictTypes = oldDictTypeRecords.map(item => item.dictType)
    const oldDictDataRecords = await this.em.find(SysDictDataEntity, {
      dictType: { $in: dictTypes },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    oldDictTypeRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })
    oldDictDataRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    // 字典类型与其字典数据需在同一事务内删除，故统一 persist 后单次 flush
    await this.em.persist([
      ...oldDictTypeRecords,
      ...oldDictDataRecords,
    ]).flush()
    await this.cacheService.deleteMany(dictTypes.map(systemDictCacheKey))
  }

  async update(dto: UpdateSystemDictTypeReqDto) {
    const { id, dictType, ...rest } = dto

    const oldRecord = await this.em.findOne(SysDictTypeEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          dictType: { $eq: dictType },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_TYPE_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }

  /**
   * 逐行导入字典类型，dictType 冲突的行跳过
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemDictTypeSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []

    for (const [index, item] of data.entries()) {
      const oldRecord = await this.em.findOne(SysDictTypeEntity, {
        dictType: { $eq: item.dictType },
      })

      if (oldRecord) {
        items.push(createImportFailure(index, '字典类型已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(SysDictTypeEntity, {
            dictName: item.dictName,
            dictType: item.dictType,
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
