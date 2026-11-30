import type { CreateSystemDeptReqDto, FindSystemDeptListReqDto, RemoveReqDto, UpdateSystemDeptReqDto } from '~shared/dtos'
import type { ImportFailureRow } from '~shared/utils'
import type { ImportSystemDeptSerDto } from './dept.excel'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysDeptEntity, SysRoleEntity, SysUserEntity } from '~db/entities'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'
import { createImportFailure, enumValueByLabel } from '~shared/utils'

@Injectable()
export class SystemDeptService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
  ) {}

  async create(dto: CreateSystemDeptReqDto) {
    const { deptKey } = dto

    const oldRecord = await this.em.findOne(SysDeptEntity, {
      deptKey: { $eq: deptKey },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_EXIST_ERROR))
    }

    const newRecord = this.em.create(SysDeptEntity, {
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(newRecord, 'create')

    await this.em.persist(newRecord).flush()
  }

  async findList(dto: FindSystemDeptListReqDto) {
    const { deptName, deptKey, isAvailable } = dto

    const result = await this.em.findAll(SysDeptEntity, {
      where: {
        deptName: deptName
          ? { $like: `%${deptName}%` }
          : {},
        deptKey: deptKey
          ? { $like: `%${deptKey}%` }
          : {},
        isAvailable: isAvailable
          ? { $eq: isAvailable }
          : {},
        isDelete: { $eq: YesOrNoEnum.NO },
      },
    })

    return result
  }

  async findExportList(dto: FindSystemDeptListReqDto) {
    const [records, all] = await Promise.all([
      this.findList(dto),
      this.em.find(SysDeptEntity, {}),
    ])
    const keyMap = new Map(all.map(item => [item.id, item.deptKey]))

    return records.map(item => ({
      ...item,
      parentKey: item.parentId
        ? keyMap.get(item.parentId) ?? ''
        : '',
    }))
  }

  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysDeptEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const deptIds = oldRecords.map(item => item.id)

    const childCount = await this.em.count(SysDeptEntity, {
      parentId: { $in: deptIds },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (childCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_HAS_CHILDREN_ERROR))
    }

    const [userCount, roleCount] = await Promise.all([
      this.em.count(SysUserEntity, {
        depts: {
          id: { $in: deptIds },
        },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
      this.em.count(SysRoleEntity, {
        depts: {
          id: { $in: deptIds },
        },
        isDelete: { $eq: YesOrNoEnum.NO },
      }),
    ])

    if (userCount > 0 || roleCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_IN_USE_ERROR))
    }

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
  }

  async update(dto: UpdateSystemDeptReqDto) {
    const { id, deptKey, ...rest } = dto

    const oldRecord = await this.em.findOne(SysDeptEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          deptKey: { $eq: deptKey },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.DEPT_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }

  async importTemplate(data: ImportSystemDeptSerDto[]) {
    let fail = 0
    const items: ImportFailureRow[] = []
    // 连同软删除记录一起比对，与 create 的唯一性校验保持一致
    const allDepts = await this.em.find(SysDeptEntity, {})
    const deptMap = new Map(allDepts.map(item => [item.deptKey, item]))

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

      const newRecord = this.em.create(SysDeptEntity, {
        deptKey: item.deptKey,
        deptName: item.deptName,
        parentId: parent?.id ?? null,
        isAvailable: enumValueByLabel(YesOrNoEnum, item.isAvailable) ?? YesOrNoEnum.YES,
        remark: item.remark,
      })
      this.contextService.bindCurrentUserToEntity(newRecord, 'create')
      this.em.persist(newRecord)
      deptMap.set(newRecord.deptKey, newRecord)
    }

    await this.em.flush()

    return { success: data.length - fail, fail, items }
  }
}
