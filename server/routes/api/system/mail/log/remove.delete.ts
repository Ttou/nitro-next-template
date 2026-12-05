import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { MailLogService } from '~server/container/modules/mail/mail-log'
import { openAPIResponses } from '~server/lib/openapi'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 批量删除邮件发送日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_MAIL_REMOVE),
    OperLogService.operLog({
      title: '邮件服务',
      businessType: OperLogBusinessTypeEnum.DELETE,
      method: 'SystemMailController_remove',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMail_remove',
      tags: ['SystemMail'],
      summary: '删除邮件日志',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()

    await resolve(MailLogService).remove(dto)
  },
})
