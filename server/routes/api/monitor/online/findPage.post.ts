import { and, inArray, like } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/core/database'
import { XltAuth } from '~server/core/xlt'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { findMonitorOnlinePageReqSchema, findMonitorOnlinePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询在线用户；total 为本次返回条数而非在线总数 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOnlinePageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_ONLINE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOnline_findPage',
      tags: ['MonitorOnline'],
      summary: '分页查询在线用户',
      responses: openAPIResponses(findMonitorOnlinePageResSchema()),
    },
  },
  async handler(event) {
    const { page, pageSize, ...remainingFields } = await event.req.json()
    const ids = await resolve(XltAuth).instance.stpLogic.getOnlineLoginIds({ page: page - 1, pageSize })

    const result = await resolve(Database).client.select().from(sysUser).where(and(
      inArray(sysUser.id, ids),
      remainingFields.userName
        ? like(sysUser.userName, `%${remainingFields.userName}%`)
        : undefined,
      remainingFields.nickName
        ? like(sysUser.nickName, `%${remainingFields.nickName}%`)
        : undefined,
    ))

    return {
      page,
      pageSize,
      data: result.map(item => omit(item, ['password'])),
      total: result.length,
    }
  },
})
