import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { OperLogService } from '~server/modules/log/oper-log'
import { MailDispatchService } from '~server/modules/mail/mail-dispatch'
import { sendTestMailReqSchema, sendTestMailResSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'

/** 同步发送测试邮件，验证 SMTP 连通性 */
export default defineValidatedHandler({
  validate: {
    body: sendTestMailReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_MAIL_TEST),
    OperLogService.withOperLog({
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

    return await resolve(MailDispatchService).sendTest(to)
  },
})
