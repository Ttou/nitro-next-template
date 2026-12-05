import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relRoleMenu, sysMenu, sysRole } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { operLog } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除菜单，存在子菜单或仍被角色引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_MENU_REMOVE),
    operLog({
      title: '菜单管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemMenuController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMenu_remove',
      tags: ['SystemMenu'],
      summary: '删除菜单',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await getDb()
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

    const [childRow] = await getDb()
      .select({
        value: count(),
      })
      .from(sysMenu)
      .where(and(
        inArray(sysMenu.parentId, menuIds),
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))

    if ((childRow?.value ?? 0) > 0) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.MENU_HAS_CHILDREN_ERROR),
      })
    }

    const [roleRow] = await getDb()
      .select({
        value: count(),
      })
      .from(sysRole)
      .where(and(
        eq(sysRole.isDelete, YesOrNoEnum.NO),
        inArray(sysRole.id, getDb()
          .select({ roleId: relRoleMenu.roleId })
          .from(relRoleMenu)
          .where(inArray(relRoleMenu.menuId, menuIds))),
      ))

    if ((roleRow?.value ?? 0) > 0) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.MENU_IN_USE_ERROR),
      })
    }

    await getDb()
      .update(sysMenu)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: resolve(RequestContext).requireCurrentUser().userName,
      })
      .where(inArray(sysMenu.id, menuIds))
  },
})
