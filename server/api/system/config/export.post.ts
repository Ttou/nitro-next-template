import { defineValidatedHandler } from 'nitro/h3'
import { sysConfig } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { exportSystemConfigExcel } from '~server/modules/excel/definitions/config.excel'
import { exportExcel } from '~server/modules/excel/io'
import { operLog } from '~server/modules/log/oper-log'
import { buildConfigCondition } from '~server/modules/system/list-query'
import { findSystemConfigPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 按筛选条件导出当前页配置（与列表查询使用同一分页参数） */
export default defineValidatedHandler({
  validate: {
    body: findSystemConfigPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_CONFIG_EXPORT),
    operLog({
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

    return await exportExcel(event, exportSystemConfigExcel(), data)
  },
})
