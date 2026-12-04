import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { z } from 'zod'
import { relRoleMenu, sysRole } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findAssignedMenuForRoleReqSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 返回角色已分配菜单的 ID 字符串数组，便于前端树形组件比对勾选 */
export default defineValidatedHandler({
  validate: {
    body: findAssignedMenuForRoleReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_ROLE_MENU_ASSIGNED),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleMenuController_assigned',
      tags: ['SystemRoleMenu'],
      summary: '查询角色已分配菜单',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(z.array(z.string())),
        },
      },
    },
  },
  async handler(event) {
    const { id } = await event.req.json()
    const [role] = await db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        eq(sysRole.id, id),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!role) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR),
      })
    }

    const records = await db
      .select({ menuId: relRoleMenu.menuId })
      .from(relRoleMenu)
      .where(eq(relRoleMenu.roleId, id))

    return records.map(record => String(record.menuId))
  },
})
