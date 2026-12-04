import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { sendTestMail } from '~server/runtime/mail-service'
import { operLog } from '~server/runtime/oper-log'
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
      operationId: 'SystemMailController_test',
      tags: ['SystemMail'],
      summary: '发送测试邮件',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(sendTestMailResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const { to } = await event.req.json()

    return await sendTestMail(to)
  },
})
