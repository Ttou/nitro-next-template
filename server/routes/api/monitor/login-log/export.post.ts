import { and, desc, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { exportMonitorLoginLogExcel } from '~server/apis/monitor/login-log/login-log.excel'
import { db } from '~server/compat/db'
import { exportExcel } from '~server/runtime/excel'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'MonitorLoginLogController_export',
      tags: ['MonitorLoginLog'],
      summary: '导出登录日志',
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
