import type { AssignMenuForRoleReqDto, FindAssignedMenuForRoleReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysMenuEntity, SysRoleEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统角色菜单服务：维护角色与菜单的关联关系
 */
@Injectable()
export class SystemRoleMenuService {
  constructor(
    private em: EntityManager,
  ) {}

  /** 以 menuIds 全量覆盖角色菜单；不存在的菜单 ID 会被静默忽略 */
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

  /** 返回角色已分配菜单的 ID 字符串数组，便于前端树形组件比对勾选 */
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
