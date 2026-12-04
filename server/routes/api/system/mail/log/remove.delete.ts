import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponses } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { removeMailLogs } from '~server/runtime/mail-log'
import { operLog } from '~server/runtime/oper-log'
import { removeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 批量删除邮件发送日志 */
export default defineValidatedHandler({
  validate: {
    body: removeReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_MAIL_REMOVE),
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
