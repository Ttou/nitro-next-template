/**
 * HTTP 状态码解析
 *
 * h3 的 `HTTPError` 用 `status`，Node 与第三方错误常见 `statusCode`；
 * 错误出口、遥测与日志中间件都需要同一套判定，这里统一实现，避免各处口径不一致。
 */

/** 取错误对象上的状态码，缺失或非数字时返回 fallback */
export function resolveErrorStatus(error: unknown, fallback = 500): number {
  if (error && typeof error === 'object') {
    const { status, statusCode } = error as { status?: unknown, statusCode?: unknown }
    const value = status ?? statusCode

    if (typeof value === 'number') {
      return value
    }
  }

  return fallback
}

/** 取用于响应体的状态码：只接受 4xx/5xx，其余一律按 500 处理 */
export function resolveResponseStatus(error: unknown): number {
  const status = resolveErrorStatus(error, 0)

  return status >= 400 && status <= 599
    ? status
    : 500
}
