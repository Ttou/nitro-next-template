import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除角色，仍被用户引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_REMOVE),
    OperLogService.operLog({
      title: '角色管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemRoleController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRole_remove',
      tags: ['SystemRole'],
      summary: '删除系统角色',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
      inArray(sysRole.id, ids),
      eq(sysRole.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    const roleIds = oldRecords.map(item => item.id)
    const [userRow] = await resolve(Database).client.select({
      value: count(),
    }).from(sysUser).where(and(
      eq(sysUser.isDelete, YesOrNoEnum.NO),
      inArray(sysUser.id, resolve(Database).client
        .select({ userId: relUserRole.userId })
        .from(relUserRole)
        .where(inArray(relUserRole.roleId, roleIds))),
    ))

    if ((userRow?.value ?? 0) > 0) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_IN_USE_ERROR),
      })
    }

    await resolve(Database).client.update(sysRole).set({
      isDelete: YesOrNoEnum.YES,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(inArray(sysRole.id, roleIds))
  },
})
