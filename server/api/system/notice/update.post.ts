import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { NoticeStreamService } from '~server/container/modules/notice/notice-stream'
import { openAPIResponses } from '~server/lib/openapi'
import { updateSystemNoticeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 局部更新公告并推送 updated 信号 */
export default defineValidatedHandler({
  validate: {
    body: updateSystemNoticeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_NOTICE_UPDATE),
    OperLogService.operLog({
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
    const [oldRecord] = await resolve(Database).client.select({ id: sysNotice.id }).from(sysNotice).where(and(
      eq(sysNotice.id, id),
      eq(sysNotice.isDelete, YesOrNoEnum.NO),
    )).limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.NOTICE_NOT_FOUND_ERROR),
      })
    }

    await resolve(Database).client.update(sysNotice).set({
      ...rest,
      updateBy: resolve(RequestContext).requireCurrentUser().userName,
    }).where(eq(sysNotice.id, id))

    await resolve(NoticeStreamService).publish('updated')
  },
})
