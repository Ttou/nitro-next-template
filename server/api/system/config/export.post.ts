import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { maskConfigValue } from '~server/constants/config.constant'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { exportSystemConfigExcel } from '~server/container/modules/excel/definitions/config.excel'
import { ExcelService } from '~server/container/modules/excel/io'

import { OperLogService } from '~server/container/modules/log/oper-log'
import { buildConfigCondition } from '~server/container/modules/system/list-query'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemConfigPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页配置（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemConfigPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_EXPORT),
    OperLogService.operLog({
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
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildConfigCondition(rest)

    const data = await resolve(Database).client.select().from(sysConfig).where(where).limit(pageSize).offset((page - 1) * pageSize)

    return await resolve(ExcelService).export(event, exportSystemConfigExcel(), data.map(maskConfigValue))
  },
})
