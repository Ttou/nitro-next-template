import type { CreateSystemDictDataReqDto, FindSystemDictDataListReqDto, RemoveReqDto, UpdateSystemDictDataReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDictDataSerDto } from './data.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDictDataEntity } from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ErrorEnum, systemDictCacheKey } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

@Injectable()
export class SystemDictDataService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private cacheService: CacheService,
  ) {}

  async create(dto: CreateSystemDictDataReqDto) {
    const { dictType, dictValue } = dto

    const oldRecord = await this.em.findOne(SysDictDataEntity, {
      $and: [
        {
          dictType: { $eq: dictType },
        },
        {
          dictValue: { $eq: dictValue },
        },
      ],
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_VALUE_EXIST_ERROR))
    }

    const config = this.em.create(SysDictDataEntity, {
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(config, 'create')

    await this.em.persist(config).flush()
    await this.cacheService.delete(systemDictCacheKey(dictType))
  }

  async findList(dto: FindSystemDictDataListReqDto) {
    const { dictType, dictLabel, isAvailable } = dto

    const result = await this.em.findAll(SysDictDataEntity, {
      where: {
        dictType: { $eq: dictType },
        dictLabel: dictLabel
          ? { $like: `%${dictLabel}%` }
          : {},
        isAvailable: isAvailable
          ? { $eq: isAvailable }
          : {},
        isDelete: { $eq: YesOrNoEnum.NO },
      },
    })

    return result
  }

  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysDictDataEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const dictTypes = new Set(oldRecords.map(item => item.dictType))

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
    await this.cacheService.deleteMany([...dictTypes].map(systemDictCacheKey))
  }

  async update(dto: UpdateSystemDictDataReqDto) {
    const { id, dictValue, ...rest } = dto

    const oldRecord = await this.em.findOne(SysDictDataEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          dictValue: { $eq: dictValue },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_VALUE_NOT_FOUND_ERROR))
    }

    // 更新可能把字典数据改挂到其他字典类型，旧、新类型的缓存都要失效
    const dictTypes = new Set([oldRecord.dictType, rest.dictType])

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
    await this.cacheService.deleteMany([...dictTypes].map(systemDictCacheKey))
  }

  async importTemplate(data: ImportSystemDictDataSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []
    const dictTypes = new Set<string>()

    for (const [index, item] of data.entries()) {
      const oldRecord = await this.em.findOne(SysDictDataEntity, {
        dictType: { $eq: item.dictType },
        dictValue: { $eq: item.dictValue },
      })

      if (oldRecord) {
        items.push(createImportFailure(index, '字典类型与字典值已存在', item))
        fail++
        continue
      }

      const newRecord = this.em.create(SysDictDataEntity, {
        dictLabel: item.dictLabel,
        dictValue: item.dictValue,
        dictType: item.dictType,
        isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
        remark: item.remark,
      })
      this.contextService.bindCurrentUserToEntity(newRecord, 'create')
      this.em.persist(newRecord)
      dictTypes.add(item.dictType)
    }

    await this.em.flush()
    await this.cacheService.deleteMany([...dictTypes].map(systemDictCacheKey))

    return { success: data.length - fail, fail, items }
  }
}
