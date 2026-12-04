import { defineValidatedHandler } from 'nitro/h3'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { permission, requireLogin } from '~server/runtime/guards'
import { findMailLogPage } from '~server/runtime/mail-log'
import { findSystemMailLogPageReqSchema, findSystemMailLogPageResSchema } from '~shared/dtos'
import { PermissionEnum } from '~shared/enums'

/** 分页查询邮件发送日志，支持收件人、类型、状态与时间范围过滤 */
export default defineValidatedHandler({
  validate: {
    body: findSystemMailLogPageReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_MAIL_FIND_PAGE),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMailController_findPage',
      tags: ['SystemMail'],
      summary: '分页查询邮件日志',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(findSystemMailLogPageResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const dto = await event.req.json()

    return await findMailLogPage(dto)
  },
})
