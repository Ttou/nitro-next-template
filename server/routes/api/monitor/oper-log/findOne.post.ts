import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysOperLog } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMonitorOperLogDetailReqSchema, findMonitorOperLogDetailResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 按 ID 查询单条操作日志详情，不存在时抛业务错误 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOperLogDetailReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_OPER_LOG_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOperLogController_findOne',
      tags: ['MonitorOperLog'],
      summary: '查询操作日志详情',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findMonitorOperLogDetailResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { id } = await event.req.json()
    const [record] = await db
      .select()
      .from(sysOperLog)
      .where(eq(sysOperLog.id, id))
      .limit(1)

    if (!record) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.OPER_LOG_NOT_FOUND_ERROR),
      })
    }

    return record
  },
})
