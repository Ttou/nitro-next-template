import { and, count, desc, gte, like, lte } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysLoginLog } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMonitorLoginLogPageReqSchema, findMonitorLoginLogPageResSchema, parseUserAgent } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询登录日志，并为每行附加解析后的 User-Agent 信息 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorLoginLogPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_LOGIN_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorLoginLogController_findPage',
      tags: ['MonitorLoginLog'],
      summary: '分页查询登录日志',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findMonitorLoginLogPageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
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

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysLoginLog)
        .where(where)
        .orderBy(desc(sysLoginLog.operateTime))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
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
