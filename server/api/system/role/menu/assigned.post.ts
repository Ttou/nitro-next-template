import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { z } from 'zod'
import { relRoleMenu, sysRole } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { findAssignedMenuForRoleReqSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 返回角色已分配菜单的 ID 字符串数组，便于前端树形组件比对勾选 */
export default defineValidatedHandler({
  validate: {
    body: findAssignedMenuForRoleReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_MENU_ASSIGNED),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRoleMenu_assigned',
      tags: ['SystemRoleMenu'],
      summary: '查询角色已分配菜单',
      responses: openAPIResponses(z.array(z.string())),
    },
  },
  async handler(event) {
    const { id } = await event.req.json()
    const [role] = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
      eq(sysRole.id, id),
      eq(sysRole.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!role) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR),
      })
    }

    const records = await resolve(Database).client.select({ menuId: relRoleMenu.menuId }).from(relRoleMenu).where(eq(relRoleMenu.roleId, id))

    return records.map(record => String(record.menuId))
  },
})
