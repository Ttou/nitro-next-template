import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysMenu } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { updateSystemMenuReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 更新菜单基础信息，定位条件包含 menuKey */
export default defineValidatedHandler({
  validate: {
    body: updateSystemMenuReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_MENU_UPDATE),
    operLog({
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
    const { id, menuKey, ...rest } = await event.req.json()
    const [oldRecord] = await db
      .select({ id: sysMenu.id })
      .from(sysMenu)
      .where(and(
        eq(sysMenu.id, id),
        eq(sysMenu.menuKey, menuKey),
        eq(sysMenu.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.MENU_NOT_FOUND_ERROR),
      })
    }

    await db
      .update(sysMenu)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysMenu.id, id))
  },
})
