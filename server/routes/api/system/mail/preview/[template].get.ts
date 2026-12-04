import { defineHandler, getRouterParam, HTTPError, setResponseHeader } from 'nitro/h3'
import { APP_ENV, AppEnvEnum, ErrorEnum } from '~server/constants/enums'
import { requireLogin } from '~server/modules/auth/guards'
import { previewMail } from '~server/modules/mail/mail-service'
import { openAPIResponses } from '~server/openapi/schema'

/** 开发环境预览模板；非开发环境一律 404，避免暴露模板内容 */
export default defineHandler({
  middleware: [
    requireLogin(),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemMail_preview',
      tags: ['SystemMail'],
      summary: '预览邮件模板（仅开发环境）',
      parameters: [
        {
          name: 'template',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: openAPIResponses({ type: 'string' }, { contentType: 'text/html' }),
    },
  },
  async handler(event) {
    if (APP_ENV !== AppEnvEnum.DEV) {
      throw new HTTPError({
        status: 404,
        message: ErrorEnum.label(ErrorEnum.FORBIDDEN_ERROR),
      })
    }

    const template = getRouterParam(event, 'template') ?? ''
    const message = await previewMail(template)

    if (!message) {
      throw new HTTPError({
        status: 404,
        message: `未知邮件模板：${template}`,
      })
    }

    setResponseHeader(event, 'content-type', 'text/html; charset=utf-8')

    return message.html
  },
})
