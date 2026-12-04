import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relRoleDept, relUserDept, sysDept, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/infra/providers/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除部门，存在子部门或仍被用户/角色引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_DEPT_REMOVE),
    operLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemDeptController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_remove',
      tags: ['SystemDept'],
      summary: '删除部门',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await getDb()
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(and(
        inArray(sysDept.id, ids),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    const deptIds = oldRecords.map(item => item.id)

    const [childRow] = await getDb()
      .select({
        value: count(),
      })
      .from(sysDept)
      .where(and(
        inArray(sysDept.parentId, deptIds),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))

    if ((childRow?.value ?? 0) > 0) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DEPT_HAS_CHILDREN_ERROR),
      })
    }

    const [[userRow], [roleRow]] = await Promise.all([
      getDb()
        .select({
          value: count(),
        })
        .from(sysUser)
        .where(and(
          eq(sysUser.isDelete, YesOrNoEnum.NO),
          inArray(sysUser.id, getDb()
            .select({ userId: relUserDept.userId })
            .from(relUserDept)
            .where(inArray(relUserDept.deptId, deptIds))),
        )),
      getDb()
        .select({
          value: count(),
        })
        .from(sysRole)
        .where(and(
          eq(sysRole.isDelete, YesOrNoEnum.NO),
          inArray(sysRole.id, getDb()
            .select({ roleId: relRoleDept.roleId })
            .from(relRoleDept)
            .where(inArray(relRoleDept.deptId, deptIds))),
        )),
    ])

    if ((userRow?.value ?? 0) > 0 || (roleRow?.value ?? 0) > 0) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DEPT_IN_USE_ERROR),
      })
    }

    await getDb()
      .update(sysDept)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysDept.id, deptIds))
  },
})
