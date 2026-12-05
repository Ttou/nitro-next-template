import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { parseUserAgent } from '~server/lib/user-agent'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { buildLoginLogCondition } from '~server/modules/log/log-list-filters'
import { findMonitorLoginLogPageReqSchema, findMonitorLoginLogPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询登录日志，并为每行附加解析后的 User-Agent 信息 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorLoginLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_LOGIN_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorLoginLog_findPage',
      tags: ['MonitorLoginLog'],
      summary: '分页查询登录日志',
      responses: openAPIResponses(findMonitorLoginLogPageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const where = buildLoginLogCondition(remainingFields)

    const [data, [totalRow]] = await Promise.all([
      resolve(Database).client.select().from(sysLoginLog).where(where).orderBy(desc(sysLoginLog.operateTime)).limit(pageSize).offset((page - 1) * pageSize),
      resolve(Database).client.select({
        value: count(),
      }).from(sysLoginLog).where(where),
    ])

    return {
      page,
      pageSize,
      data: data.map(item => ({
        ...item,
        userAgentParsed: parseUserAgent(item.userAgent),
      })),
      total: totalRow?.value ?? 0,
    }
  },
})
