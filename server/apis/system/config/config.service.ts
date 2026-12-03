import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemConfigReqDto, FindSystemConfigByKeyReqDto, FindSystemConfigPageReqDto, RemoveReqDto, UpdateSystemConfigReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemConfigSerDto } from './config.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { sysConfig } from '~db/schema'
import { CacheService } from '~nestjs-modules/cache'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum, systemConfigCacheKey } from '~server/enums'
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
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private cacheService: CacheService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 新建配置；configKey 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemConfigReqDto) {
    const { configKey } = dto

    const [oldRecord] = await this.db
      .select({ id: sysConfig.id })
      .from(sysConfig)
      .where(eq(sysConfig.configKey, configKey))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CONFIG_EXIST_ERROR))
    }

    await this.db
      .insert(sysConfig)
      .values({
        ...dto,
        isBuiltin: dto.isBuiltin ?? YesOrNoEnum.NO,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: this.contextService.getCurrentUser().userName,
      })
  }

  async findByKey(dto: FindSystemConfigByKeyReqDto) {
    const { configKey } = dto

    const [oldRecord] = await this.db
      .select()
      .from(sysConfig)
      .where(and(
        eq(sysConfig.configKey, configKey),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR))
    }

    return oldRecord
  }

  async findPage(dto: FindSystemConfigPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where = and(
      rest.configName
        ? like(sysConfig.configName, `%${rest.configName}%`)
        : undefined,
      rest.configKey
        ? like(sysConfig.configKey, `%${rest.configKey}%`)
        : undefined,
      rest.isBuiltin
        ? eq(sysConfig.isBuiltin, rest.isBuiltin)
        : undefined,
      rest.beginTime
        ? and(gte(sysConfig.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysConfig.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysConfig.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysConfig)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysConfig)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 批量软删除非内置配置，并清除这些 configKey 的缓存 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysConfig.id, configKey: sysConfig.configKey })
      .from(sysConfig)
      .where(and(
        inArray(sysConfig.id, ids),
        eq(sysConfig.isBuiltin, YesOrNoEnum.NO),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    await this.db
      .update(sysConfig)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysConfig.id, oldRecords.map(item => item.id)))

    await this.cacheService.deleteMany(oldRecords.map(item => systemConfigCacheKey(item.configKey)))
  }

  /** 按 id + configKey 定位记录后局部更新，并清除该键的缓存 */
  async update(dto: UpdateSystemConfigReqDto) {
    const { id, configKey, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysConfig.id })
      .from(sysConfig)
      .where(and(
        eq(sysConfig.id, id),
        eq(sysConfig.configKey, configKey),
        eq(sysConfig.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysConfig)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysConfig.id, id))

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
      const [oldRecord] = await this.db
        .select({ id: sysConfig.id })
        .from(sysConfig)
        .where(eq(sysConfig.configKey, item.configKey))
        .limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '参数标识已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          await this.transactionHost.tx
            .insert(sysConfig)
            .values({
              configName: item.configName,
              configKey: item.configKey,
              configValue: item.configValue,
              isBuiltin: YesOrNoEnum.NO,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy: this.contextService.getCurrentUser().userName,
            })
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
