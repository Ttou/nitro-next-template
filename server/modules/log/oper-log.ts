import type { Middleware } from 'nitro/h3'
import type { OperLogQueueData } from '~server/constants'
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { resolve } from '~server/container'
import { getOperLogQueue } from '~server/container/infra/queues'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { getClientIp } from '~server/lib/client-ip'
import { resolveErrorStatus } from '~server/lib/http-status'
import { logger } from '~server/lib/logger'

/** 命中即视为敏感字段，其值在日志中替换为掩码 */
const SENSITIVE_KEY_PATTERN = /password|token|secret|credential/i
/** 请求体序列化后的最大保留长度（字符），超出部分截断 */
const MAX_PARAM_LENGTH = 2000

export interface OperLogMetadata {
  /** 操作模块名，如「用户管理」 */
  title: string
  /** 业务类型（新增、修改、删除等） */
  businessType: IOperLogBusinessTypeEnum
  /** 控制器.方法名，用于日志检索 */
  method: string
}

/** 请求体脱敏并截断，避免把密码、密钥写入日志 */
function serializeParams(body: unknown) {
  if (body === undefined || body === null) {
    return undefined
  }

  try {
    const text = JSON.stringify(body, (key, value) => SENSITIVE_KEY_PATTERN.test(key)
      ? '******'
      : value)

    if (!text) {
      return undefined
    }

    return text.length > MAX_PARAM_LENGTH
      ? `${text.slice(0, MAX_PARAM_LENGTH)}...(truncated)`
      : text
  }
  catch {
    return undefined
  }
}

/**
 * 操作日志中间件：记录操作人、脱敏入参与耗时后异步入队。
 * 在 requireLogin 之后挂载，才能取到当前用户；入队失败只记日志，不影响业务响应。
 */
export function operLog(metadata: OperLogMetadata): Middleware {
  return async (event, next) => {
    const operateTime = new Date()
    const requestMethod = event.req.method
    const contentType = event.req.headers.get('content-type') ?? ''

    let operParam: string | undefined
    // 只解析 JSON 请求体，multipart 等大文件不复制、不解析
    if (requestMethod !== 'GET' && requestMethod !== 'HEAD' && contentType.includes('json')) {
      try {
        operParam = serializeParams(await event.req.clone().json())
      }
      catch {
        operParam = undefined
      }
    }

    const params: Omit<OperLogQueueData, 'status' | 'errorMsg' | 'costTime'> = {
      title: metadata.title,
      businessType: metadata.businessType,
      method: metadata.method,
      requestMethod,
      operName: resolve(RequestContext).getCurrentUser()?.userName ?? '',
      operUrl: `${event.url.pathname}${event.url.search}`,
      operIp: getClientIp(event),
      operParam,
      operateTime,
    }

    // 入队失败不影响业务响应，但必须消费掉 Promise，避免 unhandled rejection
    const enqueue = (data: Pick<OperLogQueueData, 'status' | 'errorMsg' | 'costTime'>) => {
      getOperLogQueue()
        .add('oper-log', {
          ...params,
          ...data,
        })
        .catch(error => logger.error(error))
    }

    try {
      const result = await next()
      enqueue({
        status: event.res.status ?? 200,
        costTime: Date.now() - operateTime.getTime(),
      })
      return result
    }
    catch (error) {
      enqueue({
        status: resolveErrorStatus(error),
        errorMsg: error instanceof Error
          ? error.message
          : String(error),
        costTime: Date.now() - operateTime.getTime(),
      })
      throw error
    }
  }
}
