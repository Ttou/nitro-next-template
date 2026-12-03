import type { TransactionalAdapterDrizzleOrm } from '@nestjs-cls/transactional-adapter-drizzle-orm'
import type { Database } from '~db/database'
import type { CreateSystemDeptReqDto, FindSystemDeptListReqDto, RemoveReqDto, UpdateSystemDeptReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDeptSerDto } from './dept.excel'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, inArray, like } from 'drizzle-orm'
import { relRoleDept, relUserDept, sysDept, sysRole, sysUser } from '~db/schema'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel, generateId } from '~shared/utils'

/**
 * 系统部门数据服务：维护部门树结构，
 * 删除前校验子部门和使用情况，导入时按部门标识解析上级关系
 */
@Injectable()
export class SystemDeptService {
  constructor(
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
    private transactionHost: TransactionHost<TransactionalAdapterDrizzleOrm<Database>>,
  ) {}

  /** 新建部门；deptKey 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemDeptReqDto) {
    const { deptKey } = dto

    const [oldRecord] = await this.db
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(eq(sysDept.deptKey, deptKey))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_EXIST_ERROR))
    }

    await this.db
      .insert(sysDept)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: this.contextService.getCurrentUser().userName,
      })
  }

  async findList(dto: FindSystemDeptListReqDto) {
    const { deptName, deptKey, isAvailable } = dto

    return await this.db
      .select()
      .from(sysDept)
      .where(and(
        deptName
          ? like(sysDept.deptName, `%${deptName}%`)
          : undefined,
        deptKey
          ? like(sysDept.deptKey, `%${deptKey}%`)
          : undefined,
        isAvailable
          ? eq(sysDept.isAvailable, isAvailable)
          : undefined,
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))
  }

  /** 导出用列表：额外把 parentId 还原为上级部门标识 parentKey */
  async findExportList(dto: FindSystemDeptListReqDto) {
    const [records, all] = await Promise.all([
      this.findList(dto),
      this.db
        .select({ id: sysDept.id, deptKey: sysDept.deptKey })
        .from(sysDept),
    ])
    const keyMap = new Map(all.map(item => [item.id, item.deptKey]))

    return records.map(item => ({
      ...item,
      parentKey: item.parentId
        ? keyMap.get(item.parentId) ?? ''
        : '',
    }))
  }

  /**
   * 软删除部门，存在子部门或仍被用户/角色引用时拒绝
   */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(and(
        inArray(sysDept.id, ids),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    const deptIds = oldRecords.map(item => item.id)

    const [childRow] = await this.db
      .select({
        value: count(),
      })
      .from(sysDept)
      .where(and(
        inArray(sysDept.parentId, deptIds),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))

    if ((childRow?.value ?? 0) > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_HAS_CHILDREN_ERROR))
    }

    const [[userRow], [roleRow]] = await Promise.all([
      this.db
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(and(
          eq(sysUser.isDelete, YesOrNoEnum.NO),
          inArray(sysUser.id, this.db
            .select({ userId: relUserDept.userId })
            .from(relUserDept)
            .where(inArray(relUserDept.deptId, deptIds))),
        )),
      this.db
        .select({
          value: count(),
        })
        .from(sysRole)
        .where(and(
          eq(sysRole.isDelete, YesOrNoEnum.NO),
          inArray(sysRole.id, this.db
            .select({ roleId: relRoleDept.roleId })
            .from(relRoleDept)
            .where(inArray(relRoleDept.deptId, deptIds))),
        )),
    ])

    if ((userRow?.value ?? 0) > 0 || (roleRow?.value ?? 0) > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_IN_USE_ERROR))
    }

    await this.db
      .update(sysDept)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysDept.id, deptIds))
  }

  async update(dto: UpdateSystemDeptReqDto) {
    const { id, deptKey, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(and(
        eq(sysDept.id, id),
        eq(sysDept.deptKey, deptKey),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysDept)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysDept.id, id))
  }

  /**
   * 逐行导入部门，按 deptKey 去重并按 parentKey 关联上级；
   * 同一文件内先出现的父级可被后续行直接引用
   *
   * @returns success 成功条数、fail 失败条数、items 失败行定位信息
   */
  async importTemplate(data: ImportSystemDeptSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []
    // 连同软删除记录一起比对，与 create 的唯一性校验保持一致
    const allDepts = await this.db
      .select({ id: sysDept.id, deptKey: sysDept.deptKey, isDelete: sysDept.isDelete })
      .from(sysDept)
    const deptMap = new Map(allDepts.map(item => [
      item.deptKey,
      { id: item.id, isDelete: item.isDelete },
    ]))

    for (const [index, item] of data.entries()) {
      if (deptMap.has(item.deptKey)) {
        items.push(createImportFailure(index, '部门标识已存在', item))
        fail++
        continue
      }

      const parentKey = item.parentKey?.trim()
      const parent = parentKey
        ? deptMap.get(parentKey)
        : undefined

      if (parentKey && !parent) {
        items.push(createImportFailure(index, '上级部门不存在', item))
        fail++
        continue
      }

      if (parent?.isDelete === YesOrNoEnum.YES) {
        items.push(createImportFailure(index, '上级部门已删除', item))
        fail++
        continue
      }

      const id = generateId()

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          await this.transactionHost.tx
            .insert(sysDept)
            .values({
              id,
              deptKey: item.deptKey,
              deptName: item.deptName,
              parentId: parent?.id ?? null,
              isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
              remark: item.remark,
              createBy: this.contextService.getCurrentUser().userName,
            })
        })
        // 主键在插入前生成，写入映射后同文件内后续行才能引用该部门作为上级
        deptMap.set(item.deptKey, { id, isDelete: YesOrNoEnum.NO })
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
