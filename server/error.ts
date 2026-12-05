import type { H3Event } from 'nitro/h3'
import { HTTPError } from 'nitro/h3'
import { ErrorEnum } from '~server/core/constants/enums'
import { getUniqueConstraintMessage } from '~server/lib/database-error'
import { resolveResponseStatus } from '~server/lib/http-status'
import { logger as rootLogger } from '~server/lib/logger'

/**
 * 错误出口的日志器：可能早于容器初始化（插件启动失败）就要记录，
 * 因此基于根 logger 建子实例，不依赖容器。
 */
const logger = rootLogger.child({ context: 'error' })

interface IValidationIssue {
  message?: string
}

interface IErrorLike {
  status?: number
  statusCode?: number
  message?: string
  name?: string
  data?: {
    issues?: IValidationIssue[]
  }
}

/** h3 校验失败把中文消息放在 data.issues[0]，与现有 StandardSchemaValidationPipe 对齐 */
function resolveMessage(error: IErrorLike): string {
  const issueMessage = error.data?.issues?.[0]?.message
  return issueMessage || error.message || ErrorEnum.label(ErrorEnum.INTERNAL_SERVER_ERROR)
}

/** 显式抛出的 HTTPError：文案是人工写好的，可以回显 */
function isDeliberateHttpError(error: IErrorLike): boolean {
  return error instanceof HTTPError || error.name === 'HTTPError'
}

/**
 * h3 统一错误出口，覆盖 DefaultFilter 的规则：
 * 唯一键冲突 → 400；其余按 status + message 输出；4xx 记 warn、5xx 记 error。
 *
 * 5xx 一律不回显原始 message：SQL 片段、内部路径与依赖错误信息不能外泄，
 * 完整错误只进日志。唯一例外是显式抛出的 HTTPError（如容器关闭期的 503）。
 */
export default async function errorHandler(error: IErrorLike, _event: H3Event): Promise<Response> {
  const uniqueMessage = getUniqueConstraintMessage(error)
  const status = uniqueMessage
    ? 400
    : resolveResponseStatus(error)
  const rawMessage = uniqueMessage ?? resolveMessage(error)
  const message = status >= 500 && !isDeliberateHttpError(error)
    ? ErrorEnum.label(ErrorEnum.INTERNAL_SERVER_ERROR)
    : rawMessage

  if (status >= 500) {
    logger.error({ err: error }, rawMessage)
  }
  else {
    logger.warn(rawMessage)
  }

  return new Response(JSON.stringify({ status, message }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
  })
}
