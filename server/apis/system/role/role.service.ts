import type { TransactionalAdapterMikroOrm } from '~server/customs'
import type { CreateSystemRoleReqDto, FindSystemRolePageReqDto, RemoveReqDto, UpdateSystemRoleReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemRoleSerDto } from './role.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { TransactionHost } from '@nestjs-cls/transactional'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDeptEntity, SysRoleEntity, SysUserEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ContextService } from '~server/modules/context'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

/**
 * 系统角色服务：维护角色及其数据权限部门范围，
 * 删除前校验角色是否仍被用户引用
 */
@Injectable()
export class SystemRoleService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
    private transactionHost: TransactionHost<TransactionalAdapterMikroOrm>,
  ) {}

  /** 新建角色；roleKey 已存在（含软删除记录）时抛错，deptIds 会解析为部门实体 */
  async create(dto: CreateSystemRoleReqDto) {
    const { roleKey, deptIds, ...rest } = dto

    const oldRecord = await this.em.findOne(SysRoleEntity, {
      roleKey: { $eq: roleKey },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_EXIST_ERROR))
    }

    const depts = await this.resolveDepts(deptIds)
    const config = this.em.create(SysRoleEntity, {
      ...rest,
      roleKey,
      depts,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(config, 'create')

    await this.em.persist(config).flush()
  }

  async findPage(dto: FindSystemRolePageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysRoleEntity, {
      $and: [
        {
          roleName: rest.roleName
            ? { $like: `%${rest.roleName}%` }
            : {},
        },
        {
          roleKey: rest.roleKey
            ? { $like: `%${rest.roleKey}%` }
            : {},
        },
        {
          isAvailable: rest.isAvailable
            ? { $eq: rest.isAvailable }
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
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      populate: ['depts'],
    })

    return { page, pageSize, data, total }
  }

  /** 软删除角色，仍被用户引用时拒绝 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysRoleEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const userCount = await this.em.count(SysUserEntity, {
      roles: {
        id: {
          $in: oldRecords.map(item => item.id),
        },
      },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (userCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_IN_USE_ERROR))
    }

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
  }

  /** deptIds 为全量覆盖语义：未包含的部门会从角色数据范围中移除 */
  async update(dto: UpdateSystemRoleReqDto) {
    const { id, roleKey, deptIds, ...rest } = dto

    const oldRecord = await this.em.findOne(SysRoleEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          roleKey: { $eq: roleKey },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    }, {
      populate: ['depts'],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    const depts = await this.resolveDepts(deptIds)

    wrap(oldRecord).assign(rest)
    oldRecord.depts.set(depts)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }

  /** 过滤掉已软删除的部门，避免角色关联到无效数据 */
  private async resolveDepts(deptIds: string[]) {
    return await this.em.find(SysDeptEntity, {
      id: { $in: deptIds },
      isDelete: { $eq: YesOrNoEnum.NO },
    })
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
      const oldRecord = await this.em.findOne(SysRoleEntity, {
        roleKey: { $eq: item.roleKey },
      })

      if (oldRecord) {
        items.push(createImportFailure(index, '角色标识已存在', item))
        fail++
        continue
      }

      try {
        // 每行独立事务：单行约束冲突只回滚该行，不影响同批次其他行
        await this.transactionHost.withTransaction(async () => {
          const em = this.transactionHost.tx
          const newRecord = em.create(SysRoleEntity, {
            roleKey: item.roleKey,
            roleName: item.roleName,
            dataScope: enumValueByLabel(DataScopeEnum, item.dataScope) ?? DataScopeEnum.ALL,
            isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
            remark: item.remark,
            depts: [],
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
