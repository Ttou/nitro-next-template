import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemPostReqDto, FindSystemPostPageReqDto, RemoveReqDto, UpdateSystemPostReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemPostSerDto } from './post.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { relUserPost, sysPost, sysUser } from '~db/schema'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 系统岗位服务：维护岗位数据，删除前校验是否仍被用户引用
 */
@Injectable()
export class SystemPostService {
  constructor(
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 新建岗位；postKey 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemPostReqDto) {
    const { postKey } = dto

    const [oldRecord] = await this.db
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(eq(sysPost.postKey, postKey))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_EXIST_ERROR))
    }

    await this.db
      .insert(sysPost)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: this.contextService.getCurrentUser().userName,
      })
  }

  async findPage(dto: FindSystemPostPageReqDto) {
    const { page, pageSize, ...rest } = dto
    const where = and(
      rest.postName
        ? like(sysPost.postName, `%${rest.postName}%`)
        : undefined,
      rest.postKey
        ? like(sysPost.postKey, `%${rest.postKey}%`)
        : undefined,
      rest.isAvailable
        ? eq(sysPost.isAvailable, rest.isAvailable)
        : undefined,
      rest.beginTime
        ? and(gte(sysPost.createdAt, new Date(rest.beginTime)), rest.endTime
            ? lte(sysPost.createdAt, new Date(rest.endTime))
            : undefined)
        : undefined,
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    )

    const [data, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(sysPost)
        .where(where)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({
          value: count(),
        })
        .from(sysPost)
        .where(where),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 软删除岗位，仍被用户引用时拒绝 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(and(
        inArray(sysPost.id, ids),
        eq(sysPost.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    const [userRow] = await this.db
      .select({
        value: count(),
      })
      .from(sysUser)
      .where(and(
        eq(sysUser.isDelete, YesOrNoEnum.NO),
        inArray(sysUser.id, this.db
          .select({ userId: relUserPost.userId })
          .from(relUserPost)
          .where(inArray(relUserPost.postId, oldRecords.map(item => item.id)))),
      ))

    if ((userRow?.value ?? 0) > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_IN_USE_ERROR))
    }

    await this.db
      .update(sysPost)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysPost.id, oldRecords.map(item => item.id)))
  }

  async update(dto: UpdateSystemPostReqDto) {
    const { id, postKey, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(and(
        eq(sysPost.id, id),
        eq(sysPost.postKey, postKey),
        eq(sysPost.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysPost)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysPost.id, id))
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
      const [oldRecord] = await this.db
        .select({ id: sysPost.id })
        .from(sysPost)
        .where(eq(sysPost.postKey, item.postKey))
        .limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '岗位标识已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          await this.transactionHost.tx
            .insert(sysPost)
            .values({
              postKey: item.postKey,
              postName: item.postName,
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
