import { basicAuthHeader, telemetryConfig } from '~server/telemetry/telemetry.config'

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
    await fetch(`${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/${path}`, {
      method: 'POST',
      headers: {
        'authorization': basicAuthHeader(telemetryConfig.user, telemetryConfig.password),
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
    })
  }
  catch {
    // 遥测链路不可用时不影响前端请求
  }
}
