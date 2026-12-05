import { desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { exportMonitorLoginLogExcel } from '~server/modules/excel/definitions/login-log.excel'

import { ExcelService } from '~server/modules/excel/excel-service'
import { buildLoginLogCondition } from '~server/modules/log/log-list-filters'
import { OperLogService } from '~server/modules/log/oper-log'
import { findMonitorLoginLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出登录日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorLoginLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_LOGIN_LOG_EXPORT),
    OperLogService.withOperLog({
      title: '登录日志',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'MonitorLoginLogController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorLoginLog_export',
      tags: ['MonitorLoginLog'],
      summary: '导出登录日志',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { page: _page, pageSize: _pageSize, ...remainingFields } = await event.req.json()
    const where = buildLoginLogCondition(remainingFields)

    const data = await resolve(Database).client.select().from(sysLoginLog).where(where).orderBy(desc(sysLoginLog.operateTime))

    return await resolve(ExcelService).exportWorkbook(event, exportMonitorLoginLogExcel(), data)
  },
})
