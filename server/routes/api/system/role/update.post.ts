import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relRoleDept, sysDept, sysRole } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { updateSystemRoleReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** deptIds 为全量覆盖语义：未包含的部门会从角色数据范围中移除 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemRoleReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_UPDATE),
    OperLogService.operLog({
      title: '角色管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemRoleController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRole_update',
      tags: ['SystemRole'],
      summary: '更新系统角色',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, roleKey, deptIds, ...rest } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
      eq(sysRole.id, id),
      eq(sysRole.roleKey, roleKey),
      eq(sysRole.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ROLE_NOT_FOUND_ERROR),
      })
    }

    const depts = await resolve(Database).client.select({ id: sysDept.id }).from(sysDept).where(and(
      inArray(sysDept.id, deptIds),
      eq(sysDept.isDelete, YesOrNoEnum.NO),
    ))
    const updateBy = resolve(RequestContext).requireCurrentUser().userName

    await resolve(Database).client.transaction(async (tx) => {
      await tx
        .update(sysRole)
        .set({
          ...rest,
          updateBy,
        })
        .where(eq(sysRole.id, id))

      await tx
        .delete(relRoleDept)
        .where(eq(relRoleDept.roleId, id))

      if (depts.length > 0) {
        await tx
          .insert(relRoleDept)
          .values(depts.map(dept => ({ roleId: id, deptId: dept.id })))
      }
    })
  },
})
