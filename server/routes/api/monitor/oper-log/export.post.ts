import { and, desc, eq, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/compat/db'
import { exportMonitorOperLogExcel } from '~server/lib/excel-definitions/oper-log.excel'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'MonitorOperLogController_export',
      tags: ['MonitorOperLog'],
      summary: '导出操作日志',
      responses: {
        200: {
          description: '请求成功',
          content: {
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
              schema: { type: 'string', format: 'binary' },
            },
          },
        },
      },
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
