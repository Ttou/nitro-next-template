import { and, desc, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/infra/db'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { exportMonitorOperLogExcel } from '~server/modules/excel/definitions/oper-log.excel'
import { exportExcel } from '~server/modules/excel/io'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
import { findMonitorOperLogPageReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 导出操作日志：忽略分页参数，按筛选条件全量输出 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_OPER_LOG_EXPORT),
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
    const where = and(
      rest.title
        ? like(sysOperLog.title, `%${rest.title}%`)
        : undefined,
      rest.operName
        ? like(sysOperLog.operName, `%${rest.operName}%`)
        : undefined,
      rest.businessType
        ? eq(sysOperLog.businessType, rest.businessType)
        : undefined,
      rest.beginTime
        ? and(gte(sysOperLog.operateTime, new Date(rest.beginTime)), rest.endTime
            ? lte(sysOperLog.operateTime, new Date(rest.endTime))
            : undefined)
        : undefined,
    )

    const data = await db
      .select()
      .from(sysOperLog)
      .where(where)
      .orderBy(desc(sysOperLog.operateTime))

    return await exportExcel(event, exportMonitorOperLogExcel(), data)
  },
})
