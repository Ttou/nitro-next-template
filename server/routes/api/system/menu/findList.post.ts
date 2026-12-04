import { and, eq, like } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { z } from 'zod'
import { sysMenu } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { openAPIResponses } from '~server/openapi/schema'
import { findSystemMenuListReqSchema, sysMenuEntityExcludeRelationSchema } from '~shared/dtos'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 条件查询菜单列表（含禁用项），按入库顺序返回 */
export default defineValidatedHandler({
  validate: {
    body: findSystemMenuListReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_MENU_FIND_LIST),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMenu_findList',
      tags: ['SystemMenu'],
      summary: '查询菜单列表',
      responses: openAPIResponses(z.array(sysMenuEntityExcludeRelationSchema())),
    },
  },
  async handler(event) {
    const { menuName, menuKey, isAvailable } = await event.req.json()

    return await db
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
  },
})
