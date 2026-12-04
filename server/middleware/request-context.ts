import type { H3Event } from 'nitro/h3'
import { runWithRequestContext } from '~server/modules/auth/context'

/**
 * 全局中间件：为每个请求建立 ALS 上下文，后续鉴权与业务代码可直接读取当前事件/用户。
 */
export default function requestContextMiddleware(event: H3Event, next: () => unknown) {
  return runWithRequestContext(event, next)
}
