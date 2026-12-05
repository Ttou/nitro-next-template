import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { findMonitorOperLogDetailReqSchema, findMonitorOperLogDetailResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 按 ID 查询单条操作日志详情，不存在时抛业务错误 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogDetailReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLog_findOne',
      tags: ['MonitorOperLog'],
      summary: '查询操作日志详情',
      responses: openAPIResponses(findMonitorOperLogDetailResSchema()),
    },
  },
  async handler(event) {
    const { id } = await event.req.json()
    const [record] = await resolve(Database).client.select().from(sysOperLog).where(eq(sysOperLog.id, id)).limit(1)

    if (!record) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.OPER_LOG_NOT_FOUND_ERROR),
      })
    }

    return record
  },
})
