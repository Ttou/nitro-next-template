import type { H3Event } from 'nitro/h3'
import { logger } from '~server/compat/logger'
import { getUniqueConstraintMessage } from '~server/customs/database-error'
import { ErrorEnum } from '~server/enums'

interface ValidationIssue {
  message?: string
}

interface ErrorLike {
  status?: number
  statusCode?: number
  message?: string
  data?: {
    issues?: ValidationIssue[]
  }
}

function resolveStatus(error: ErrorLike): number {
  const status = error.status ?? error.statusCode
  return typeof status === 'number' && status >= 400 && status <= 599
    ? status
    : 500
}

/** h3 校验失败把中文消息放在 data.issues[0]，与现有 StandardSchemaValidationPipe 对齐 */
function resolveMessage(error: ErrorLike): string {
  const issueMessage = error.data?.issues?.[0]?.message
  return issueMessage || error.message || ErrorEnum.label(ErrorEnum.INTERNAL_SERVER_ERROR)
}

/**
 * h3 统一错误出口，覆盖 DefaultFilter 的规则：
 * 唯一键冲突 → 400；其余按 status + message 输出；4xx 记 warn、5xx 记 error。
 */
export default async function errorHandler(error: ErrorLike, _event: H3Event): Promise<Response> {
  const uniqueMessage = getUniqueConstraintMessage(error)
  const status = uniqueMessage
    ? 400
    : resolveStatus(error)
  const message = uniqueMessage ?? resolveMessage(error)

  if (status >= 500) {
    logger.error({ err: error }, message)
  }
  else {
    logger.warn(message)
  }

  return new Response(JSON.stringify({ status, message }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  })
}
