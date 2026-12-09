import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemConfigReqDto, FindSystemConfigByKeyReqDto, FindSystemConfigPageReqDto, RemoveReqDto, UpdateSystemConfigReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemConfigSerDto } from './config.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysConfigEntity } from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ErrorEnum, systemConfigCacheKey } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 系统配置数据服务：负责参数键值的持久化，
 * 并在更新/删除时同步清理按 configKey 生成的查询缓存
 */
@Injectable()
export class SystemConfigService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private cacheService: CacheService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 新建配置；configKey 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemConfigReqDto) {
    const { configKey } = dto

    const oldRecord = await this.em.findOne(SysConfigEntity, {
      configKey: { $eq: configKey },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CONFIG_EXIST_ERROR))
    }

    const config = this.em.create(SysConfigEntity, {
      ...dto,
      isBuiltin: dto.isBuiltin ?? YesOrNoEnum.NO,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(config, 'create')

    await this.em.persist(config).flush()
  }

  async findByKey(dto: FindSystemConfigByKeyReqDto) {
    const { configKey } = dto

    const oldRecord = await this.em.findOne(SysConfigEntity, {
      configKey: { $eq: configKey },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR))
    }

    return oldRecord
  }

  async findPage(dto: FindSystemConfigPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysConfigEntity, {
      $and: [
        {
          configName: rest.configName
            ? { $like: `%${rest.configName}%` }
            : {},
        },
        {
          configKey: rest.configKey
            ? { $like: `%${rest.configKey}%` }
            : {},
        },
        {
          isBuiltin: rest.isBuiltin
            ? { $eq: rest.isBuiltin }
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

  /** 批量软删除非内置配置，并清除这些 configKey 的缓存 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysConfigEntity, {
      id: { $in: ids },
      isBuiltin: { $eq: YesOrNoEnum.NO },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const configKeys = oldRecords.map(item => item.configKey)

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
    await this.cacheService.deleteMany(configKeys.map(systemConfigCacheKey))
  }

  /** 按 id + configKey 定位记录后局部更新，并清除该键的缓存 */
  async update(dto: UpdateSystemConfigReqDto) {
    const { id, configKey, ...rest } = dto

    const oldRecord = await this.em.findOne(SysConfigEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          configKey: { $eq: configKey },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
    await this.cacheService.delete(systemConfigCacheKey(configKey))
  }

  /**
   * 逐行导入配置，configKey 冲突的行跳过并记录失败明细
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemConfigSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []

    for (const [index, item] of data.entries()) {
      const oldRecord = await this.em.findOne(SysConfigEntity, {
        configKey: { $eq: item.configKey },
      })

      if (oldRecord) {
        items.push(createImportFailure(index, '参数标识已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(SysConfigEntity, {
            configName: item.configName,
            configKey: item.configKey,
            configValue: item.configValue,
            isBuiltin: YesOrNoEnum.NO,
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
