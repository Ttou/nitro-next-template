import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemDictDataReqDto, FindSystemDictDataListReqDto, RemoveReqDto, UpdateSystemDictDataReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDictDataSerDto } from './data.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, eq, inArray, like } from 'drizzle-orm'
import { sysDictData } from '~db/schema'
import { CacheService } from '~nestjs-modules/cache'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum, systemDictCacheKey } from '~server/enums'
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
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private cacheService: CacheService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 新建字典项；同类型下 dictValue 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemDictDataReqDto) {
    const { dictType, dictValue } = dto

    const [oldRecord] = await this.db
      .select({ id: sysDictData.id })
      .from(sysDictData)
      .where(and(
        eq(sysDictData.dictType, dictType),
        eq(sysDictData.dictValue, dictValue),
      ))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_VALUE_EXIST_ERROR))
    }

    await this.db
      .insert(sysDictData)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: this.contextService.getCurrentUser().userName,
      })

    await this.cacheService.delete(systemDictCacheKey(dictType))
  }

  async findList(dto: FindSystemDictDataListReqDto) {
    const { dictType, dictLabel, isAvailable } = dto

    return await this.db
      .select()
      .from(sysDictData)
      .where(and(
        eq(sysDictData.dictType, dictType),
        dictLabel
          ? like(sysDictData.dictLabel, `%${dictLabel}%`)
          : undefined,
        isAvailable
          ? eq(sysDictData.isAvailable, isAvailable)
          : undefined,
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))
  }

  /** 软删除字典项，并清除这些记录所属字典类型的缓存 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysDictData.id, dictType: sysDictData.dictType })
      .from(sysDictData)
      .where(and(
        inArray(sysDictData.id, ids),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    await this.db
      .update(sysDictData)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysDictData.id, oldRecords.map(item => item.id)))

    await this.cacheService.deleteMany([
      ...new Set(oldRecords.map(item => item.dictType)),
    ].map(systemDictCacheKey))
  }

  async update(dto: UpdateSystemDictDataReqDto) {
    const { id, dictValue, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysDictData.id, dictType: sysDictData.dictType })
      .from(sysDictData)
      .where(and(
        eq(sysDictData.id, id),
        eq(sysDictData.dictValue, dictValue),
        eq(sysDictData.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DICT_VALUE_NOT_FOUND_ERROR))
    }

    // 更新可能把字典数据改挂到其他字典类型，旧、新类型的缓存都要失效
    const dictTypes = new Set([oldRecord.dictType, rest.dictType])

    await this.db
      .update(sysDictData)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysDictData.id, id))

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
      const [oldRecord] = await this.db
        .select({ id: sysDictData.id })
        .from(sysDictData)
        .where(and(
          eq(sysDictData.dictType, item.dictType),
          eq(sysDictData.dictValue, item.dictValue),
        ))
        .limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '字典类型与字典值已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          await this.transactionHost.tx
            .insert(sysDictData)
            .values({
              dictLabel: item.dictLabel,
              dictValue: item.dictValue,
              dictType: item.dictType,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy: this.contextService.getCurrentUser().userName,
            })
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
