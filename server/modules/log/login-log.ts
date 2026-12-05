import type { H3Event, Middleware } from 'nitro/h3'
import type { QueueRegistry } from '~server/core/queue-registry'
import type { ILoginLogQueueData } from '~server/modules/worker/login-log-worker'
import { Component } from '~server/container/component'
import { resolve } from '~server/container/registry'
import { getClientIp } from '~server/lib/client-ip'
import { resolveErrorStatus } from '~server/lib/http-status'

/**
 * 登录日志中间件：记录 IP、账号、UA 与结果后异步入队，不阻塞登录响应。
 *
 * `withLoginLog` 是静态工厂，把 resolve 推迟到请求期（路由模块在启动期加载）。
 */
export class LoginLogService extends Component<{ queues: QueueRegistry }> {
  static override readonly key = 'loginLog'
  static override readonly order = 330

  static withLoginLog(): Middleware {
    return (event, next) => resolve(LoginLogService).record(event, next)
  }

  async record(event: H3Event, next: () => unknown): Promise<unknown> {
    const operateTime = new Date()
    const base: Omit<ILoginLogQueueData, 'status' | 'errorMsg' | 'costTime'> = {
      ip: getClientIp(event),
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

    const enqueue = (data: Pick<ILoginLogQueueData, 'status' | 'errorMsg'>) => {
      this.deps.queues.loginLog.add('login-log', {
        ...base,
        ...data,
        costTime: Date.now() - operateTime.getTime(),
      }).catch(error => this.logger.error(error))
    }

    try {
      const result = await next()
      enqueue({ status: 200 })
      return result
    }
    catch (error) {
      enqueue({
        status: resolveErrorStatus(error),
        errorMsg: error instanceof Error
          ? error.message
          : String(error),
      })
      throw error
    }
  }
}
