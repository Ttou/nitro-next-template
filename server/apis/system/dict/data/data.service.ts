import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemDictDataReqDto, FindSystemDictDataListReqDto, RemoveReqDto, UpdateSystemDictDataReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDictDataSerDto } from './data.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDictDataEntity } from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ErrorEnum, systemDictCacheKey } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 字典数据服务：同一字典类型下 dictValue 需唯一，
 * 所有写操作都会清除对应字典类型的缓存
 */
@Injectable()
export class SystemDictDataService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private cacheService: CacheService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 新建字典项；同类型下 dictValue 已存在（含软删除记录）时抛错 */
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

  /** 软删除字典项，并清除这些记录所属字典类型的缓存 */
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

  /**
   * 逐行导入字典项，同类型下 dictValue 冲突的行跳过；
   * 结束后统一清除涉及字典类型的缓存
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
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

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(SysDictDataEntity, {
            dictLabel: item.dictLabel,
            dictValue: item.dictValue,
            dictType: item.dictType,
            isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
            remark: item.remark,
          })
          this.contextService.bindCurrentUserToEntity(newRecord, 'create')
          await em.persist(newRecord).flush()
        })
        dictTypes.add(item.dictType)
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

    await this.cacheService.deleteMany([...dictTypes].map(systemDictCacheKey))

    return { success: data.length - fail, fail, items }
  }
}
