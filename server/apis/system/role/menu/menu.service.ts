import type { Database } from '~db/database'
import type { AssignMenuForRoleReqDto, FindAssignedMenuForRoleReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, eq, inArray } from 'drizzle-orm'
import { relRoleMenu, sysMenu, sysRole } from '~db/schema'
import { ErrorEnum } from '~server/enums'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统角色菜单服务：维护角色与菜单的关联关系
 */
@Injectable()
export class SystemRoleMenuService {
  constructor(
    @InjectDrizzle() private db: Database,
  ) {}

  /** 以 menuIds 全量覆盖角色菜单；不存在的菜单 ID 会被静默忽略 */
  async assign(dto: AssignMenuForRoleReqDto) {
    const [role] = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        eq(sysRole.id, dto.id),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!role) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    const menus = await this.db
      .select({ id: sysMenu.id })
      .from(sysMenu)
      .where(and(
        inArray(sysMenu.id, dto.menuIds),
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))

    await this.db.transaction(async (tx) => {
      await tx
        .delete(relRoleMenu)
        .where(eq(relRoleMenu.roleId, dto.id))

      if (menus.length > 0) {
        await tx
          .insert(relRoleMenu)
          .values(menus.map(menu => ({ roleId: dto.id, menuId: menu.id })))
      }
    })
  }

  /** 返回角色已分配菜单的 ID 字符串数组，便于前端树形组件比对勾选 */
  async assigned(dto: FindAssignedMenuForRoleReqDto) {
    const [role] = await this.db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        eq(sysRole.id, dto.id),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!role) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR))
    }

    const records = await this.db
      .select({ menuId: relRoleMenu.menuId })
      .from(relRoleMenu)
      .where(eq(relRoleMenu.roleId, dto.id))

    return records.map(record => String(record.menuId))
  }
}
