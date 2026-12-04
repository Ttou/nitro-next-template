import { defineValidatedHandler } from 'nitro/h3'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { sendTestMail } from '~server/modules/mail/mail-service'
import { openAPIResponses } from '~server/openapi/schema'
import { sendTestMailReqSchema, sendTestMailResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 同步发送测试邮件，验证 SMTP 连通性 */
export default defineValidatedHandler({
  validate: {
    body: sendTestMailReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_MAIL_TEST),
    operLog({
      title: '邮件服务',
      businessType: OperLogBusinessTypeEnum.OTHER,
      method: 'SystemMailController_test',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMail_test',
      tags: ['SystemMail'],
      summary: '发送测试邮件',
      responses: openAPIResponses(sendTestMailResSchema()),
    },
  },
  async handler(event) {
    const { to } = await event.req.json()

    return await sendTestMail(to)
  },
})
