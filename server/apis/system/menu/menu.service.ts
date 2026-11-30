import type { CreateSystemMenuReqDto, FindSystemMenuListReqDto, RemoveReqDto, UpdateSystemMenuReqDto } from '~shared/dtos'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysMenuEntity, SysRoleEntity } from '~db/entities'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'

@Injectable()
export class SystemMenuService {
  constructor(
    private em: EntityManager,
    private contextService: ContextService,
  ) {}

  async create(dto: CreateSystemMenuReqDto) {
    const { menuKey } = dto

    const oldRecord = await this.em.findOne(SysMenuEntity, {
      menuKey: { $eq: menuKey },
    })

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_EXIST_ERROR))
    }

    const newRecord = this.em.create(SysMenuEntity, {
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
    })
    this.contextService.bindCurrentUserToEntity(newRecord, 'create')

    await this.em.persist(newRecord).flush()
  }

  async findList(dto: FindSystemMenuListReqDto) {
    const { menuName, menuKey, isAvailable } = dto

    const result = await this.em.findAll(SysMenuEntity, {
      where: {
        menuName: menuName
          ? { $like: `%${menuName}%` }
          : {},
        menuKey: menuKey
          ? { $like: `%${menuKey}%` }
          : {},
        isAvailable: isAvailable
          ? { $eq: isAvailable }
          : {},
        isDelete: { $eq: YesOrNoEnum.NO },
      },
    })

    return result
  }

  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.em.find(SysMenuEntity, {
      id: { $in: ids },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (oldRecords.length === 0) {
      return
    }

    const menuIds = oldRecords.map(item => item.id)

    const childCount = await this.em.count(SysMenuEntity, {
      parentId: { $in: menuIds },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (childCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_HAS_CHILDREN_ERROR))
    }

    const roleCount = await this.em.count(SysRoleEntity, {
      menus: {
        id: { $in: menuIds },
      },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    if (roleCount > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_IN_USE_ERROR))
    }

    oldRecords.forEach((item) => {
      item.isDelete = YesOrNoEnum.YES
      this.contextService.bindCurrentUserToEntity(item, 'update')
    })

    await this.em.persist(oldRecords).flush()
  }

  async update(dto: UpdateSystemMenuReqDto) {
    const { id, menuKey, ...rest } = dto

    const oldRecord = await this.em.findOne(SysMenuEntity, {
      $and: [
        {
          id: { $eq: id },
        },
        {
          menuKey: { $eq: menuKey },
        },
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign(rest)
    this.contextService.bindCurrentUserToEntity(oldRecord, 'update')

    await this.em.persist(oldRecord).flush()
  }
}
