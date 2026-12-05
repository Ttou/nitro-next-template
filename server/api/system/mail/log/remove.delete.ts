import { defineValidatedHandler } from 'nitro/h3'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { openAPIResponses } from '~server/lib/openapi'
import { operLog } from '~server/modules/log/oper-log'
import { removeMailLogs } from '~server/modules/mail/mail-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 批量删除邮件发送日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_MAIL_REMOVE),
    operLog({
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

    await removeMailLogs(dto)
  },
})
