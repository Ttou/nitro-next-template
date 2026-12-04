import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponses } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { publishNoticeChange } from '~server/runtime/notice-stream'
import { operLog } from '~server/runtime/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除公告并推送 removed 信号 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_NOTICE_REMOVE),
    operLog({
      title: '通知公告',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemNoticeController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemNotice_remove',
      tags: ['SystemNotice'],
      summary: '删除通知公告',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { ids } = await event.req.json()
    const oldRecords = await db
      .select({ id: sysNotice.id })
      .from(sysNotice)
      .where(and(
        inArray(sysNotice.id, ids),
        eq(sysNotice.isDelete, YesOrNoEnum.NO),
      ))

    if (oldRecords.length === 0) {
      return
    }

    await db
      .update(sysNotice)
      .set({
        isDelete: YesOrNoEnum.YES,
        updateBy: requireCurrentUser().userName,
      })
      .where(inArray(sysNotice.id, oldRecords.map(item => item.id)))

    await publishNoticeChange('removed')
  },
})
