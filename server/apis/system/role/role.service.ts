import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemRoleReqDto, FindSystemRolePageReqDto, RemoveReqDto, UpdateSystemRoleReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemRoleSerDto } from './role.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { relRoleDept, relUserRole, sysDept, sysRole, sysUser } from '~db/schema'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel, generateId } from '~shared/utils'

/**
 * 系统角色服务：维护角色及其数据权限部门范围，
 * 删除前校验角色是否仍被用户引用
 */
@Injectable()
export class SystemRoleService {
  constructor(
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 新建角色；roleKey 已存在（含软删除记录）时抛错，deptIds 会解析为部门关联 */
  async create(dto: CreateSystemRoleReqDto) {
    const { roleKey, deptIds, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(eq(sysRole.roleKey, roleKey))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_EXIST_ERROR))
    }

    const depts = await this.resolveDepts(deptIds)
    const createBy = this.contextService.getCurrentUser().userName

    await this.db.transaction(async (tx) => {
      const id = generateId()
      await tx
        .insert(sysRole)
        .values({
          ...rest,
          id,
          roleKey,
          isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
          createBy,
        })

      if (depts.length > 0) {
        await tx
          .insert(relRoleDept)
          .values(depts.map(dept => ({ roleId: id, deptId: dept.id })))
      }
    })
  }

  async findPage(dto: FindSystemRolePageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, [totalRow]] = await Promise.all([
      this.db.query.sysRole.findMany({
        where: {
          AND: [
            rest.roleName
              ? {
                  roleName: { like: `%${rest.roleName}%` },
                }
              : {},
            rest.roleKey
              ? {
                  roleKey: { like: `%${rest.roleKey}%` },
                }
              : {},
            rest.isAvailable
              ? {
                  isAvailable: { eq: rest.isAvailable },
                }
              : {},
            rest.beginTime
              ? {
                  createdAt: {
                    gte: new Date(rest.beginTime),
                    ...(rest.endTime
                      ? {
                          lte: new Date(rest.endTime),
                        }
                      : {}),
                  },
                }
              : {},
            { isDelete: YesOrNoEnum.NO },
          ],
        },
        with: { depts: true },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      this.db
        .select({
          value: count(),
        })
        .from(sysRole)
        .where(and(
          rest.roleName
            ? like(sysRole.roleName, `%${rest.roleName}%`)
            : undefined,
          rest.roleKey
            ? like(sysRole.roleKey, `%${rest.roleKey}%`)
            : undefined,
          rest.isAvailable
            ? eq(sysRole.isAvailable, rest.isAvailable)
            : undefined,
          rest.beginTime
            ? and(gte(sysRole.createdAt, new Date(rest.beginTime)), rest.endTime
                ? lte(sysRole.createdAt, new Date(rest.endTime))
                : undefined)
            : undefined,
          eq(sysRole.isDelete, YesOrNoEnum.NO),
        )),
    ])

    return {
      page,
      pageSize,
      data,
      total: totalRow?.value ?? 0,
    }
  }

  /** 软删除角色，仍被用户引用时拒绝 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        inArray(sysRole.id, ids),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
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
          .select({ userId: relUserRole.userId })
          .from(relUserRole)
          .where(inArray(relUserRole.roleId, oldRecords.map(item => item.id)))),
      ))

    if ((userRow?.value ?? 0) > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_IN_USE_ERROR))
    }

    await this.db
      .update(sysRole)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysRole.id, oldRecords.map(item => item.id)))
  }

  /** deptIds 为全量覆盖语义：未包含的部门会从角色数据范围中移除 */
  async update(dto: UpdateSystemRoleReqDto) {
    const { id, roleKey, deptIds, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        eq(sysRole.id, id),
        eq(sysRole.roleKey, roleKey),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    const depts = await this.resolveDepts(deptIds)
    const updateBy = this.contextService.getCurrentUser().userName

    await this.db.transaction(async (tx) => {
      await tx
        .update(sysRole)
        .set({
          ...rest,
          updateBy,
        })
        .where(eq(sysRole.id, id))

      await tx
        .delete(relRoleDept)
        .where(eq(relRoleDept.roleId, id))

      if (depts.length > 0) {
        await tx
          .insert(relRoleDept)
          .values(depts.map(dept => ({ roleId: id, deptId: dept.id })))
      }
    })
  }

  /** 过滤掉已软删除的部门，避免角色关联到无效数据 */
  private async resolveDepts(deptIds: string[]) {
    return await this.db
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(and(
        inArray(sysDept.id, deptIds),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))
  }

  /**
   * 逐行导入角色，roleKey 冲突的行跳过；
   * 导入数据不含部门，新建角色默认无数据范围部门
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemRoleSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []

    for (const [index, item] of data.entries()) {
      const [oldRecord] = await this.db
        .select({ id: sysRole.id })
        .from(sysRole)
        .where(eq(sysRole.roleKey, item.roleKey))
        .limit(1)

      if (oldRecord) {
        items.push(createImportFailure(index, '角色标识已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          await this.transactionHost.tx
            .insert(sysRole)
            .values({
              roleKey: item.roleKey,
              roleName: item.roleName,
              dataScope: enumValueByLabel(DataScopeEnum, item.dataScope) ?? DataScopeEnum.ALL,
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
