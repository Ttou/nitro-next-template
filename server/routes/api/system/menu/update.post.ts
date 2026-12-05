import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysMenu } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateSystemMenuReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 更新菜单基础信息，定位条件包含 menuKey */
export default defineValidatedHandler({
  validate: {
    body: updateSystemMenuReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_MENU_UPDATE),
    OperLogService.withOperLog({
      title: '菜单管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemMenuController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMenu_update',
      tags: ['SystemMenu'],
      summary: '更新菜单',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, menuKey, ...remainingFields } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysMenu.id }).from(sysMenu).where(and(
      eq(sysMenu.id, id),
      eq(sysMenu.menuKey, menuKey),
      eq(sysMenu.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.MENU_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysMenu).set({
      ...remainingFields,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysMenu.id, id))
  },
})
