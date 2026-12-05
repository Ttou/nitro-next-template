import { defineValidatedHandler } from 'nitro/h3'
import { sysRole } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { exportSystemRoleExcel } from '~server/modules/excel/definitions/role.excel'

import { ExcelService } from '~server/modules/excel/excel-service'
import { OperLogService } from '~server/modules/log/oper-log'
import { buildRoleCondition } from '~server/modules/system/system-list-filters'
import { findSystemRolePageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页角色（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemRolePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_EXPORT),
    OperLogService.withOperLog({
      title: '角色管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemRoleController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemRole_export',
      tags: ['SystemRole'],
      summary: '导出系统角色',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildRoleCondition(remainingFields)(sysRole)

    const data = await resolve(Database).client.select().from(sysRole).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).exportWorkbook(event, exportSystemRoleExcel(), data)
  },
})
