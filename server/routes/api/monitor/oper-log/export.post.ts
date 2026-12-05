import { desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { exportMonitorOperLogExcel } from '~server/modules/excel/definitions/oper-log.excel'

import { ExcelService } from '~server/modules/excel/excel-service'
import { buildOperLogCondition } from '~server/modules/log/log-list-filters'
import { OperLogService } from '~server/modules/log/oper-log'
import { findMonitorOperLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出操作日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_OPER_LOG_EXPORT),
    OperLogService.withOperLog({
      title: '操作日志',
      businessType: OperLogBusinessTypeEnum.EXPORT,
      method: 'MonitorOperLogController_export',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLog_export',
      tags: ['MonitorOperLog'],
      summary: '导出操作日志',
      responses: openAPIResponses({ type: 'string', format: 'binary' }, { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    },
  },
  async handler(event) {
    const { page: _page, pageSize: _pageSize, ...remainingFields } = await event.req.json()
    const where = buildOperLogCondition(remainingFields)

    const data = await resolve(Database).client.select().from(sysOperLog).where(where).orderBy(desc(sysOperLog.operateTime))

    return await resolve(ExcelService).exportWorkbook(event, exportMonitorOperLogExcel(), data)
  },
})
