import { desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { exportMonitorOperLogExcel } from '~server/modules/excel/definitions/oper-log.excel'
import { exportExcel } from '~server/modules/excel/io'
import { buildOperLogCondition } from '~server/modules/log/list-query'
import { operLog } from '~server/modules/log/oper-log'
import { findMonitorOperLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出操作日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_OPER_LOG_EXPORT),
    operLog({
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
    const { page: _page, pageSize: _pageSize, ...rest } = await event.req.json()
    const where = buildOperLogCondition(rest)

    const data = await resolve(Database).client.select().from(sysOperLog).where(where).orderBy(desc(sysOperLog.operateTime))

    return await exportExcel(event, exportMonitorOperLogExcel(), data)
  },
})
