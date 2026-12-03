import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemDictTypeReqDto, FindSystemDictDetailByKeyReqDto, FindSystemDictTypePageReqDto, RemoveReqDto, UpdateSystemDictTypeReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDictTypeSerDto } from './type.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { sysDictData, sysDictType } from '~db/schema'
import { CacheService } from '~nestjs-modules/cache'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum, systemDictCacheKey } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 字典类型服务：维护字典分类，删除时会级联软删除该类型下的全部字典数据
 */
@Injectable()
export class SystemDictTypeService {
  constructor(
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private cacheService: CacheService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 新建字典类型；dictType 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemDictTypeReqDto) {
    const { dictType } = dto

    const [oldRecord] = await this.db
      .select({ id: sysDictType.id })
      .from(sysDictType)
      .where(eq(sysDictType.dictType, dictType))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_TYPE_EXIST_ERROR))
    }

    await this.db
      .insert(sysDictType)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: this.contextService.getCurrentUser().userName,
      })
  }

  /** 仅返回该类型下启用且未删除的字典项，结果会被接口层缓存 */
  async findByKey(dto: FindSystemDictDetailByKeyReqDto) {
    return await this.db
      .select()
      .from(sysDictData)
      .where(and(
        eq(sysDictData.dictType, dto.dictType),
        eq(sysDictData.isAvailable, YesOrNoEnum.YES),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))
  }

  async findPage(dto: FindSystemDictTypePageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where = and(
      rest.dictName
        ? like(sysDictType.dictName, `%${rest.dictName}%`)
        : undefined,
      rest.dictType
        ? like(sysDictType.dictType, `%${rest.dictType}%`)
        : undefined,
      rest.isAvailable
        ? eq(sysDictType.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(sysDictType.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysDictType.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysDictType.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysDictType)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysDictType)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 删除字典类型并级联软删除其下字典数据，同时清除这些类型的缓存 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto
    const updateBy = this.contextService.getCurrentUser().userName

    const oldDictTypeRecords = await this.db
      .select({ id: sysDictType.id, dictType: sysDictType.dictType })
      .from(sysDictType)
      .where(and(
        inArray(sysDictType.id, ids),
        eq(sysDictType.isDelete, YesOrNoEnum.NO),
      ))

    if (oldDictTypeRecords.length === 0) {
      return
    }

    const dictTypes = oldDictTypeRecords.map(item => item.dictType)

    // 字典类型与其字典数据需在同一事务内删除，避免只删了一半
    await this.db.transaction(async (tx) => {
      await tx
        .update(sysDictType)
        .set({ isDelete: YesOrNoEnum.YES, updateBy })
        .where(inArray(sysDictType.id, oldDictTypeRecords.map(item => item.id)))

      await tx
        .update(sysDictData)
        .set({ isDelete: YesOrNoEnum.YES, updateBy })
        .where(and(
          inArray(sysDictData.dictType, dictTypes),
          eq(sysDictData.isDelete, YesOrNoEnum.NO),
        ))
    })

    await this.cacheService.deleteMany(dictTypes.map(systemDictCacheKey))
  }

  async update(dto: UpdateSystemDictTypeReqDto) {
    const { id, dictType, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysDictType.id })
      .from(sysDictType)
      .where(and(
        eq(sysDictType.id, id),
        eq(sysDictType.dictType, dictType),
        eq(sysDictType.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_TYPE_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysDictType)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysDictType.id, id))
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
      const [oldRecord] = await this.db
        .select({ id: sysDictType.id })
        .from(sysDictType)
        .where(eq(sysDictType.dictType, item.dictType))
        .limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '字典类型已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          await this.transactionHost.tx
            .insert(sysDictType)
            .values({
              dictName: item.dictName,
              dictType: item.dictType,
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
