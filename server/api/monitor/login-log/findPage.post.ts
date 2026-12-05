import { count, desc } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { buildLoginLogCondition } from '~server/modules/log/list-query'
import { findMonitorLoginLogPageReqSchema, findMonitorLoginLogPageResSchema, parseUserAgent } from '~shared/dtos'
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
    const { page, pageSize, ...rest } = await event.req.json()
    const where = buildLoginLogCondition(rest)

    const [data, [totalRow]] = await Promise.all([
      getDb()
        .select()
        .from(sysLoginLog)
        .where(where)
        .orderBy(desc(sysLoginLog.operateTime))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      getDb()
        .select({
          value: count(),
        })
        .from(sysLoginLog)
        .where(where),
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
