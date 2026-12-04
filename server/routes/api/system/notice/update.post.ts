import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { openAPIResponses } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { publishNoticeChange } from '~server/runtime/notice-stream'
import { operLog } from '~server/runtime/oper-log'
import { updateSystemNoticeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 局部更新公告并推送 updated 信号 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemNoticeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_NOTICE_UPDATE),
    operLog({
      title: '通知公告',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemNoticeController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemNotice_update',
      tags: ['SystemNotice'],
      summary: '更新通知公告',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, ...rest } = await event.req.json()
    const [oldRecord] = await db
      .select({ id: sysNotice.id })
      .from(sysNotice)
      .where(and(
        eq(sysNotice.id, id),
        eq(sysNotice.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.NOTICE_NOT_FOUND_ERROR),
      })
    }

    await db
      .update(sysNotice)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysNotice.id, id))

    await publishNoticeChange('updated')
  },
})
