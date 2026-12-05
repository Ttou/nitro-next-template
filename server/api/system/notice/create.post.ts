import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { NoticeStreamService } from '~server/container/modules/notice/notice-stream'
import { openAPIResponses } from '~server/lib/openapi'
import { createSystemNoticeReqSchema } from '~shared/dtos'
import { NoticeStatusEnum, OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 新建公告（默认正常状态），入库后推送 created 信号 */
export default defineValidatedHandler({
  validate: {
    body: createSystemNoticeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_NOTICE_CREATE),
    OperLogService.operLog({
      title: '通知公告',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemNoticeController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemNotice_create',
      tags: ['SystemNotice'],
      summary: '创建通知公告',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()

    await resolve(Database).client.insert(sysNotice).values({
      ...dto,
      status: dto.status ?? NoticeStatusEnum.NORMAL,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })

    await resolve(NoticeStreamService).publish('created')
  },
})
