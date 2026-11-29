import type { AssignMenuForRoleReqDto, FindAssignedMenuForRoleReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysMenuEntity, SysRoleEntity } from '~db/entities'
import { ErrorEnum } from '~server/enums'
import { YesOrNoEnum } from '~shared/enums'

@Injectable()
export class SystemRoleMenuService {
  constructor(
    private em: EntityManager,
  ) {}

  async assign(dto: AssignMenuForRoleReqDto) {
    const role = await this.em.findOne(SysRoleEntity, {
      id: { $eq: dto.id },
      isDelete: { $eq: YesOrNoEnum.NO },
    }, {
      populate: ['menus'],
    })

    if (!role) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    const menus = await this.em.find(SysMenuEntity, {
      id: { $in: dto.menuIds },
      isDelete: { $eq: YesOrNoEnum.NO },
    })

    role.menus.removeAll()

    for (const menu of menus) {
      role.menus.add(menu)
    }

    await this.em.persist(role).flush()
  }

  async assigned(dto: FindAssignedMenuForRoleReqDto) {
    const role = await this.em.findOne(SysRoleEntity, {
      id: { $eq: dto.id },
      isDelete: { $eq: YesOrNoEnum.NO },
    }, {
      populate: ['menus'],
    })

    if (!role) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    return role.menus.map(v => String(v.id))
  }
}
