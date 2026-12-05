import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { updateSystemPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + postKey 定位记录后局部更新 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemPostReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_UPDATE),
    OperLogService.operLog({
      title: '岗位管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemPostController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_update',
      tags: ['SystemPost'],
      summary: '更新岗位',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, postKey, ...rest } = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysPost.id }).from(sysPost).where(and(
      eq(sysPost.id, id),
      eq(sysPost.postKey, postKey),
      eq(sysPost.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysPost).set({
      ...rest,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysPost.id, id))
  },
})
