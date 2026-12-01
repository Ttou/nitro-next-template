import type { NodeRequest, NodeResponse } from '@nestjs/platform-node'

/**
 * 扩展后的请求对象，承载鉴权与 token 模块在请求级共享的状态
 */
export interface IRequest extends NodeRequest {
  /** xlt-token 请求级共享状态，需在多次 createHttpContext 之间保持同一引用 */
  _xltState?: Record<string, unknown>
  /** basic-auth 中间件解析出的凭证 */
  auth?: { user: string, password: string }
}

/** 响应对象类型别名，供中间件签名使用 */
export interface IResponse extends NodeResponse {}

/** Express 风格的 next 回调，传入 err 表示将错误交给后续错误处理 */
export type INextFunction = (err?: Error) => void
