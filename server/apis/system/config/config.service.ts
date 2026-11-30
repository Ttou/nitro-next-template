import type { CreateSystemConfigReqDto, FindSystemConfigByKeyReqDto, FindSystemConfigPageReqDto, RemoveReqDto, UpdateSystemConfigReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemConfigSerDto } from './config.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysConfigEntity } from '~db/entities'
import { CacheService } from '~nestjs-modules/cache'
import { ErrorEnum, systemConfigCacheKey } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

@Injectable()
export class SystemConfigService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private cacheService: CacheService,
  ) {}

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

      const newRecord = this.em.create(SysConfigEntity, {
        configName: item.configName,
        configKey: item.configKey,
        configValue: item.configValue,
        isBuiltin: YesOrNoEnum.NO,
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
