import { defineValidatedHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { MailLogService } from '~server/container/modules/mail/mail-log'
import { openAPIResponses } from '~server/lib/openapi'
import { findSystemMailLogPageReqSchema, findSystemMailLogPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询邮件发送日志，支持收件人、类型、状态与时间范围过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemMailLogPageReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.MONITOR_MAIL_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMail_findPage',
      tags: ['SystemMail'],
      summary: '分页查询邮件日志',
      responses: openAPIResponses(findSystemMailLogPageResSchema()),
    },
  },
  async handler(event) {
    const dto = await event.req.json()

    return await resolve(MailLogService).findPage(dto)
  },
})
