import { and, inArray, like } from 'drizzle-orm'
import { omit } from 'es-toolkit'
import { defineValidatedHandler } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMonitorOnlinePageReqSchema, findMonitorOnlinePageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询在线用户；total 为本次返回条数而非在线总数 */
export default defineValidatedHandler({
  validate: {
    body: findMonitorOnlinePageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.MONITOR_ONLINE_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'MonitorOnlineController_findPage',
      tags: ['MonitorOnline'],
      summary: '分页查询在线用户',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findMonitorOnlinePageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { page, pageSize, ...rest } = await event.req.json()
    const ids = await getXltInstance().stpLogic.getOnlineLoginIds({ page: page - 1, pageSize })

    const result = await db
      .select()
      .from(sysUser)
      .where(and(
        inArray(sysUser.id, ids),
        rest.userName
          ? like(sysUser.userName, `%${rest.userName}%`)
          : undefined,
        rest.nickName
          ? like(sysUser.nickName, `%${rest.nickName}%`)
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
