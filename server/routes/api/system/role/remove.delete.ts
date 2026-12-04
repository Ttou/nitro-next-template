import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除角色，仍被用户引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_ROLE_REMOVE),
    operLog({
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
    const oldRecords = await db
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        inArray(sysRole.id, ids),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    const roleIds = oldRecords.map(item => item.id)
    const [userRow] = await db
      .select({
        value: count(),
      })
      .from(sysUser)
      .where(and(
        eq(sysUser.isDelete, YesOrNoEnum.NO),
        inArray(sysUser.id, db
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

    await db
      .update(sysRole)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysRole.id, roleIds))
  },
})
