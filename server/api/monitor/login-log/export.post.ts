import { desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { exportMonitorLoginLogExcel } from '~server/modules/excel/definitions/login-log.excel'
import { exportExcel } from '~server/modules/excel/io'
import { buildLoginLogCondition } from '~server/modules/log/list-query'
import { operLog } from '~server/modules/log/oper-log'
import { findMonitorLoginLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出登录日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorLoginLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_LOGIN_LOG_EXPORT),
    operLog({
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

    return await exportExcel(event, exportMonitorLoginLogExcel(), data)
  },
})
