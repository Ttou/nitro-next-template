import { defineValidatedHandler } from 'nitro/h3'
import { sysRole } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { exportSystemRoleExcel } from '~server/container/modules/excel/definitions/role.excel'
import { ExcelService } from '~server/container/modules/excel/io'

import { OperLogService } from '~server/container/modules/log/oper-log'
import { buildRoleCondition } from '~server/container/modules/system/list-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemRolePageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页角色（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemRolePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_ROLE_EXPORT),
    OperLogService.operLog({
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
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildRoleCondition(rest)(sysRole)

    const data = await resolve(Database).client.select().from(sysRole).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).export(event, exportSystemRoleExcel(), data)
  },
})
