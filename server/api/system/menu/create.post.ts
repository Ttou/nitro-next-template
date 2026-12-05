import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysMenu } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { createSystemMenuReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建菜单；menuKey 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemMenuReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_MENU_CREATE),
    operLog({
      title: '菜单管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemMenuController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMenu_create',
      tags: ['SystemMenu'],
      summary: '创建菜单',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [oldRecord] = await getDb()
      .select({ id: sysMenu.id })
      .from(sysMenu)
      .where(eq(sysMenu.menuKey, dto.menuKey))
      .limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.MENU_EXIST_ERROR),
      })
    }

    await getDb()
      .insert(sysMenu)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: requireCurrentUser().userName,
      })
  },
})
