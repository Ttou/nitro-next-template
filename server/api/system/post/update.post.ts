import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { updateSystemPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 按 id + postKey 定位记录后局部更新 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemPostReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_POST_UPDATE),
    operLog({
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
    const [oldRecord] = await getDb()
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(and(
        eq(sysPost.id, id),
        eq(sysPost.postKey, postKey),
        eq(sysPost.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_NOT_FOUND_ERROR),
      })
    }

    await getDb()
      .update(sysPost)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysPost.id, id))
  },
})
