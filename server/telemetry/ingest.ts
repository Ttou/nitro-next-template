import { resolve } from '~server/container'
import { LoggerService } from '~server/container/infra/logger'
import { basicAuthHeader, telemetryConfig } from '~server/telemetry/telemetry.config'

/** 转发超时（毫秒）：OpenObserve 挂起时不能让上报请求长期占住连接与内存 */
const FORWARD_TIMEOUT_MS = 5_000

/** 浏览器遥测同源代理：凭证留在服务端，转发失败一律静默降级 */
export async function forwardTelemetry(
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  if (!telemetryConfig.enabled) {
    return
  }

  try {
    const response = await fetch(`${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/${path}`, {
      method: 'POST',
      headers: {
        'authorization': basicAuthHeader(telemetryConfig.user, telemetryConfig.password),
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(FORWARD_TIMEOUT_MS),
    })

    // 不检查状态就会把 4xx/5xx 当成功：凭证失效、流不存在等问题会一直静默
    if (!response.ok) {
      resolve(LoggerService).for('telemetry-ingest').warn({ path, status: response.status }, '遥测转发返回非成功状态')
    }
  }
  catch (error) {
    // 遥测链路不可用时不影响前端请求
    resolve(LoggerService).for('telemetry-ingest').warn({ err: error, path }, '遥测转发失败')
  }
}
