import { and, desc, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { exportMonitorLoginLogExcel } from '~server/modules/excel/definitions/login-log.excel'
import { exportExcel } from '~server/modules/excel/io'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { findMonitorLoginLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出登录日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorLoginLogPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_LOGIN_LOG_EXPORT),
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
    const where = and(
      rest.userName
        ? like(sysLoginLog.userName, `%${rest.userName}%`)
        : undefined,
      rest.beginTime
        ? and(gte(sysLoginLog.operateTime, new Date(rest.beginTime)), rest.endTime
            ? lte(sysLoginLog.operateTime, new Date(rest.endTime))
            : undefined)
        : undefined,
    )

    const data = await db
      .select()
      .from(sysLoginLog)
      .where(where)
      .orderBy(desc(sysLoginLog.operateTime))

    return await exportExcel(event, exportMonitorLoginLogExcel(), data)
  },
})
