import type { H3Event, Middleware } from 'nitro/h3'
import type { QueueRegistry } from '~server/core/queue-registry'
import type { RequestContext } from '~server/modules/auth/request-context'
import type { IOperLogQueueData } from '~server/modules/worker/oper-log-worker'
import type { IOperLogBusinessTypeEnumValue } from '~shared/enums'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { getClientIp } from '~server/lib/client-ip'
import { resolveErrorStatus } from '~server/lib/http-status'

/** 命中即视为敏感字段，其值在日志中替换为掩码 */
const SENSITIVE_KEY_PATTERN = /password|token|secret|credential/i
/** 请求体序列化后的最大保留长度（字符），超出部分截断 */
const MAX_PARAM_LENGTH = 2000

export interface IOperLogMetadata {
  /** 操作模块名，如「用户管理」 */
  title: string
  /** 业务类型（新增、修改、删除等） */
  businessType: IOperLogBusinessTypeEnumValue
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
 *
 * `withOperLog` 是静态工厂：路由模块在启动期加载，早于容器初始化，
 * 因此工厂只返回闭包，把 `resolve(OperLogService)` 推迟到请求期。
 */
export class OperLogService extends Component<{ queues: QueueRegistry, requestContext: RequestContext }> {
  static override readonly key = 'operLog'
  static override readonly order = 320

  static withOperLog(metadata: IOperLogMetadata): Middleware {
    return (event, next) => resolve(OperLogService).record(event, next, metadata)
  }

  async record(event: H3Event, next: () => unknown, metadata: IOperLogMetadata): Promise<unknown> {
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

    const params: Omit<IOperLogQueueData, 'status' | 'errorMsg' | 'costTime'> = {
      title: metadata.title,
      businessType: metadata.businessType,
      method: metadata.method,
      requestMethod,
      operName: this.deps.requestContext.getCurrentUser()?.userName ?? '',
      operUrl: `${event.url.pathname}${event.url.search}`,
      operIp: getClientIp(event),
      operParam,
      operateTime,
    }

    // 入队失败不影响业务响应，但必须消费掉 Promise，避免 unhandled rejection
    const enqueue = (data: Pick<IOperLogQueueData, 'status' | 'errorMsg' | 'costTime'>) => {
      this.deps.queues.operLog.add('oper-log', {
        ...params,
        ...data,
      }).catch(error => this.logger.error(error))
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
