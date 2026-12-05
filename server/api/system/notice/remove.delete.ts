import { and, eq, inArray } from 'drizzle-orm'
import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { NoticeStreamService } from '~server/container/modules/notice/notice-stream'
import { openAPIResponses } from '~server/lib/openapi'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 软删除公告并推送 removed 信号 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_NOTICE_REMOVE),
    OperLogService.operLog({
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
    const oldRecords = await resolve(Database).client.select({ id: sysNotice.id }).from(sysNotice).where(and(
      inArray(sysNotice.id, ids),
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    ))

    if (oldRecords.length === 0) {
      return
    }

    await resolve(Database).client.update(sysNotice).set({
      isDelete: YesOrNoEnum.YES,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(inArray(sysNotice.id, oldRecords.map(item => item.id)))

    await resolve(NoticeStreamService).publish('removed')
  },
})
