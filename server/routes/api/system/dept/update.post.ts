import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { DataScopeService } from '~server/modules/auth/data-scope'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateSystemDeptReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 更新部门基础信息，定位条件包含 deptKey */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDeptReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DEPT_UPDATE),
    OperLogService.withOperLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemDeptController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_update',
      tags: ['SystemDept'],
      summary: '更新部门',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, deptKey, ...remainingFields } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysDept.id }).from(sysDept).where(and(
      eq(sysDept.id, id),
      eq(sysDept.deptKey, deptKey),
      eq(sysDept.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DEPT_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysDept).set({
      ...remainingFields,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysDept.id, id))

    // 父部门可能变更，数据范围缓存立即失效
    resolve(DataScopeService).invalidateDeptTree()
  },
})
