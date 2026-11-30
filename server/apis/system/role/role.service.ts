import type { CreateSystemRoleReqDto, FindSystemRolePageReqDto, RemoveReqDto, UpdateSystemRoleReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemRoleSerDto } from './role.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDeptEntity, SysRoleEntity, SysUserEntity } from '~db/entities'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

@Injectable()
export class SystemRoleService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
  ) {}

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

  private async resolveDepts(deptIds: string[]) {
    return await this.em.find(SysDeptEntity, {
      id: { $in: deptIds },
      isDelete: { $eq: YesOrNoEnum.NO },
    })
  }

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

      const newRecord = this.em.create(SysRoleEntity, {
        roleKey: item.roleKey,
        roleName: item.roleName,
        dataScope: enumValueByLabel(DataScopeEnum, item.dataScope) ?? DataScopeEnum.ALL,
        isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
        remark: item.remark,
        depts: [],
      })
      this.contextService.bindCurrentUserToEntity(newRecord, 'create')
      this.em.persist(newRecord)
    }

    await this.em.flush()

    return { success: data.length - fail, fail, items }
  }
}
