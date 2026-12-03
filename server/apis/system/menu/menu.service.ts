import type { Database } from '~db/database'
import type { CreateSystemMenuReqDto, FindSystemMenuListReqDto, RemoveReqDto, UpdateSystemMenuReqDto } from '~shared/dtos'
import { BadRequestException, Injectable } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { and, count, eq, inArray, like } from 'drizzle-orm'
import { relRoleMenu, sysMenu, sysRole } from '~db/schema'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统菜单服务：维护菜单树，删除前校验子菜单与角色引用
 */
@Injectable()
export class SystemMenuService {
  constructor(
    @InjectDrizzle() private db: Database,
    private contextService: ContextService,
  ) {}

  /** 新建菜单；menuKey 已存在（含软删除记录）时抛错 */
  async create(dto: CreateSystemMenuReqDto) {
    const { menuKey } = dto

    const [oldRecord] = await this.db
      .select({ id: sysMenu.id })
      .from(sysMenu)
      .where(eq(sysMenu.menuKey, menuKey))
      .limit(1)

    if (oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_EXIST_ERROR))
    }

    await this.db
      .insert(sysMenu)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: this.contextService.getCurrentUser().userName,
      })
  }

  async findList(dto: FindSystemMenuListReqDto) {
    const { menuName, menuKey, isAvailable } = dto

    return await this.db
      .select()
      .from(sysMenu)
      .where(and(
        menuName
          ? like(sysMenu.menuName, `%${menuName}%`)
          : undefined,
        menuKey
          ? like(sysMenu.menuKey, `%${menuKey}%`)
          : undefined,
        isAvailable
          ? eq(sysMenu.isAvailable, isAvailable)
          : undefined,
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))
  }

  /** 软删除菜单，存在子菜单或仍被角色引用时拒绝 */
  async remove(dto: RemoveReqDto) {
    const { ids } = dto

    const oldRecords = await this.db
      .select({ id: sysMenu.id })
      .from(sysMenu)
      .where(and(
        inArray(sysMenu.id, ids),
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    const menuIds = oldRecords.map(item => item.id)

    const [childRow] = await this.db
      .select({
        value: count(),
      })
      .from(sysMenu)
      .where(and(
        inArray(sysMenu.parentId, menuIds),
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))

    if ((childRow?.value ?? 0) > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_HAS_CHILDREN_ERROR))
    }

    const [roleRow] = await this.db
      .select({
        value: count(),
      })
      .from(sysRole)
      .where(and(
        eq(sysRole.isDelete, YesOrNoEnum.NO),
        inArray(sysRole.id, this.db
          .select({ roleId: relRoleMenu.roleId })
          .from(relRoleMenu)
          .where(inArray(relRoleMenu.menuId, menuIds))),
      ))

    if ((roleRow?.value ?? 0) > 0) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_IN_USE_ERROR))
    }

    await this.db
      .update(sysMenu)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(inArray(sysMenu.id, menuIds))
  }

  async update(dto: UpdateSystemMenuReqDto) {
    const { id, menuKey, ...rest } = dto

    const [oldRecord] = await this.db
      .select({ id: sysMenu.id })
      .from(sysMenu)
      .where(and(
        eq(sysMenu.id, id),
        eq(sysMenu.menuKey, menuKey),
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.MENU_NOT_FOUND_ERROR))
    }

    await this.db
      .update(sysMenu)
      .set({
        ...rest,
        updateBy: this.contextService.getCurrentUser().userName,
      })
      .where(eq(sysMenu.id, id))
  }
}
