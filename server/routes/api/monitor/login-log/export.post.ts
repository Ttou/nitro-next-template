import { desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { exportMonitorLoginLogExcel } from '~server/container/modules/excel/definitions/login-log.excel'
import { ExcelService } from '~server/container/modules/excel/io'

import { buildLoginLogCondition } from '~server/container/modules/log/list-query'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { findMonitorLoginLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出登录日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorLoginLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_LOGIN_LOG_EXPORT),
    OperLogService.operLog({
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
    const { page: _page, pageSize: _pageSize, ...rest } = await event.req.json()
    const where = buildLoginLogCondition(rest)

    const data = await resolve(Database).client.select().from(sysLoginLog).where(where).orderBy(desc(sysLoginLog.operateTime))

    return await resolve(ExcelService).export(event, exportMonitorLoginLogExcel(), data)
  },
})
