import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relRoleMenu, sysMenu, sysRole } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { UserSnapshotService } from '~server/container/modules/auth/user-snapshot'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { assignMenuForRoleReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 以 menuIds 全量覆盖角色菜单；不存在的菜单 ID 会被静默忽略 */
export default defineValidatedHandler({
  validate: {
    body: assignMenuForRoleReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_MENU_ASSIGN),
    OperLogService.operLog({
      title: '角色分配菜单',
      businessType: OperLogBusinessTypeEnum.GRANT,
      method: 'SystemRoleMenuController_assign',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleMenu_assign',
      tags: ['SystemRoleMenu'],
      summary: '为角色分配菜单',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [role] = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
      eq(sysRole.id, dto.id),
      eq(sysRole.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!role) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR),
      })
    }

    const menus = await resolve(Database).client.select({ id: sysMenu.id }).from(sysMenu).where(and(
      inArray(sysMenu.id, dto.menuIds),
      eq(sysMenu.isDelete, YesOrNoEnum.NO),
    ))

    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .delete(relRoleMenu)
        .where(eq(relRoleMenu.roleId, dto.id))

      if (menus.length > 0) {
        await tx
          .insert(relRoleMenu)
          .values(menus.map(menu => ({ roleId: dto.id, menuId: menu.id })))
      }
    })

    // 角色菜单变化影响该角色下所有用户，直接清空快照
    resolve(UserSnapshotService).clear()
  },
})
