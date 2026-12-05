import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { updateSystemPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + postKey 定位记录后局部更新 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemPostReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_UPDATE),
    OperLogService.withOperLog({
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
    const { id, postKey, ...remainingFields } = await event.req.json()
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
      ...remainingFields,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysPost.id, id))
  },
})
