import type { Middleware } from 'nitro/h3'
import type { LoginLogQueueData } from '~server/modules/queues'
import { getRequestIP } from 'nitro/h3'
import { logger } from '~server/compat/logger'
import { loginLogQueue } from '~server/compat/queues'

function resolveStatus(error: unknown): number {
  if (error && typeof error === 'object') {
    const candidate = error as { status?: number, statusCode?: number }
    const status = candidate.status ?? candidate.statusCode
    if (typeof status === 'number') {
      return status
    }
  }
  return 500
}

/**
 * 登录日志中间件：记录 IP、账号、UA 与结果后异步入队，不阻塞登录响应。
 * 请求体在 defineValidatedHandler 校验前先用 clone 读取，避免消耗原始流。
 */
export function loginLog(): Middleware {
  return async (event, next) => {
    const operateTime = new Date()
    const base: Omit<LoginLogQueueData, 'token' | 'status' | 'errorMsg' | 'costTime'> = {
      ip: getRequestIP(event) ?? 'unknown',
      userName: '',
      userAgent: event.req.headers.get('user-agent') ?? '',
      operateTime,
    }

    try {
      const body = await event.req.clone().json() as { userName?: string }
      base.userName = body.userName ?? ''
    }
    catch {
      // 请求体非法时留给校验层报错，日志里账号留空
    }

    const enqueue = (data: Pick<LoginLogQueueData, 'status' | 'token' | 'errorMsg'>) => {
      loginLogQueue
        .add('login-log', {
          ...base,
          ...data,
          costTime: Date.now() - operateTime.getTime(),
        })
        .catch(error => logger.error(error))
    }

    try {
      const result = await next()
      enqueue({
        status: 200,
        token: typeof result === 'string'
          ? result
          : undefined,
      })
      return result
    }
    catch (error) {
      enqueue({
        status: resolveStatus(error),
        errorMsg: error instanceof Error
          ? error.message
          : String(error),
      })
      throw error
    }
  }
}
