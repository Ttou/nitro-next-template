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
import { createSystemMenuReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建菜单；未删除的 menuKey 已存在时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemMenuReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_MENU_CREATE),
    OperLogService.withOperLog({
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
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同 key 菜单不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysMenu.id }).from(sysMenu).where(and(
      eq(sysMenu.isDelete, YesOrNoEnum.NO),
      eq(sysMenu.menuKey, dto.menuKey),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.MENU_EXIST_ERROR),
      })
    }

    await resolve(Database).client.insert(sysMenu).values({
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })
  },
})
