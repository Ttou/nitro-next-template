import type { CreateSystemDictTypeReqDto, FindSystemDictDetailByKeyReqDto, FindSystemDictTypePageReqDto, RemoveReqDto, UpdateSystemDictTypeReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDictTypeSerDto } from './type.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDictDataEntity, SysDictTypeEntity } from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ErrorEnum, systemDictCacheKey } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

@Injectable()
export class SystemDictTypeService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private cacheService: CacheService,
  ) {}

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

      const newRecord = this.em.create(SysDictTypeEntity, {
        dictName: item.dictName,
        dictType: item.dictType,
        isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
        remark: item.remark,
      })
      this.contextService.bindCurrentUserToEntity(newRecord, 'create')
      this.em.persist(newRecord)
    }

    await this.em.flush()

    return { success: data.length - fail, fail, items }
  }
}
