import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { resolve } from '~server/container'
import { maskConfigValue } from '~server/core/constants/config.constant'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { exportSystemConfigExcel } from '~server/modules/excel/definitions/config.excel'

import { ExcelService } from '~server/modules/excel/excel-service'
import { OperLogService } from '~server/modules/log/oper-log'
import { buildConfigCondition } from '~server/modules/system/system-list-filters'
import { findSystemConfigPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页配置（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemConfigPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_EXPORT),
    OperLogService.withOperLog({
      title: '配置管理',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'SystemConfigController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemConfig_export',
      tags: ['SystemConfig'],
      summary: '导出系统配置',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildConfigCondition(remainingFields)

    const data = await resolve(Database).client.select().from(sysConfig).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).exportWorkbook(event, exportSystemConfigExcel(), data.map(maskConfigValue))
  },
})
