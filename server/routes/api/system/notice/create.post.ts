import { defineValidatedHandler } from 'nitro/h3'
import { sysNotice } from '~db/schema'
import { db } from '~server/compat/db'
import { openAPIResponses } from '~server/openapi/schema'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { publishNoticeChange } from '~server/runtime/notice-stream'
import { operLog } from '~server/runtime/oper-log'
import { createSystemNoticeReqSchema } from '~shared/dtos'
import { NoticeStatusEnum, OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 新建公告（默认正常状态），入库后推送 created 信号 */
export default defineValidatedHandler({
  validate: {
    body: createSystemNoticeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_NOTICE_CREATE),
    operLog({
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

    await db
      .insert(sysNotice)
      .values({
        ...dto,
        status: dto.status ?? NoticeStatusEnum.NORMAL,
        createBy: requireCurrentUser().userName,
      })

    await publishNoticeChange('created')
  },
})
