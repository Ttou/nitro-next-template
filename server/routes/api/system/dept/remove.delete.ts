import { and, count, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relRoleDept, relUserDept, sysDept, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { DataScopeService } from '~server/container/modules/auth/data-scope'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { softDeleteKey } from '~server/lib/soft-delete'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除部门，存在子部门或仍被用户/角色引用时拒绝 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DEPT_REMOVE),
    OperLogService.operLog({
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
    const oldRecords = await resolve(Database).client.select({ id: sysDept.id }).from(sysDept).where(and(
      inArray(sysDept.id, ids),
      eq(sysDept.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    const deptIds = oldRecords.map(item => item.id)

    const [childRow] = await resolve(Database).client.select({
      value: count(),
    }).from(sysDept).where(and(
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
      resolve(Database).client.select({
        value: count(),
      }).from(sysUser).where(and(
        eq(sysUser.isDelete, YesOrNoEnum.NO),
        inArray(sysUser.id, resolve(Database).client
          .select({ userId: relUserDept.userId })
          .from(relUserDept)
          .where(inArray(relUserDept.deptId, deptIds))),
      )),
      resolve(Database).client.select({
        value: count(),
      }).from(sysRole).where(and(
        eq(sysRole.isDelete, YesOrNoEnum.NO),
        inArray(sysRole.id, resolve(Database).client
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

    await resolve(Database).client.update(sysDept).set({
      isDelete: YesOrNoEnum.YES,
      // 唯一索引含 is_delete，软删行会占住 (key, '1')，不改写则同一 deptKey 第二次软删必然冲突
      deptKey: softDeleteKey(sysDept.deptKey, sysDept.id),
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(and(
      inArray(sysDept.id, deptIds),
      eq(sysDept.isDelete, YesOrNoEnum.NO),
    ))

    // 部门被软删，数据范围缓存立即失效
    resolve(DataScopeService).invalidateDeptTree()
  },
})
