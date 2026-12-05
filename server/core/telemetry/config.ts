import { Buffer } from 'node:buffer'
import { env } from 'node:process'
import { APP_ENV, AppEnvEnum } from '~server/core/constants/enums'

/** 本地 compose 中 openobserve 的固定凭据，只允许出现在 dev 环境 */
const DEV_TELEMETRY_USER = 'admin@example.com'
const DEV_TELEMETRY_PASSWORD = 'Complexpass#123'

/**
 * OpenObserve 遥测配置
 *
 * 默认值面向本地 compose 中的 openobserve（端口 5080）；容器内通过
 * OPENOBSERVE_ENDPOINT 改为 http://openobserve:5080 即可。
 */
export interface TelemetryConfig {
  /** 总开关，false 时 tracer/meter/日志流均不创建 */
  enabled: boolean
  /** OpenObserve 根地址，不带结尾斜杠 */
  endpoint: string
  /** 组织名，对应 URL 中的 {org} 段 */
  organization: string
  /** Basic Auth 用户名（根用户邮箱或采集账号） */
  user: string
  /** Basic Auth 密码或采集 token */
  password: string
  /** 服务名，写入 resource 属性 service.name */
  serviceName: string
  /** 采样比例 0~1，仅对根 span 生效 */
  sampleRatio: number
  logStream: string
  traceStream: string
  metricStream: string
  /** 浏览器端上报的链路与日志独立成流，便于区分来源与单独设置保留策略 */
  webTraceStream: string
  webLogStream: string
}

function parseSampleRatio(value: string | undefined): number {
  const ratio = Number(value)
  return Number.isFinite(ratio) && ratio >= 0 && ratio <= 1
    ? ratio
    : 1
}

export const telemetryConfig: TelemetryConfig = {
  // 默认开启：OpenObserve 不可用时导出静默失败，不影响业务
  enabled: env.TELEMETRY_ENABLED !== 'false',
  endpoint: (env.OPENOBSERVE_ENDPOINT || 'http://127.0.0.1:5080').replace(/\/+$/, ''),
  organization: env.OPENOBSERVE_ORG || 'default',
  user: env.OPENOBSERVE_USER || DEV_TELEMETRY_USER,
  password: env.OPENOBSERVE_PASSWORD || DEV_TELEMETRY_PASSWORD,
  serviceName: env.OTEL_SERVICE_NAME || env.APP_NAME || 'nitro_template',
  sampleRatio: parseSampleRatio(env.OTEL_TRACES_SAMPLE_RATIO),
  logStream: env.OTEL_LOG_STREAM || 'server_logs',
  traceStream: env.OTEL_TRACE_STREAM || 'server_traces',
  metricStream: env.OTEL_METRIC_STREAM || 'server_metrics',
  webTraceStream: env.OTEL_WEB_TRACE_STREAM || 'web_traces',
  webLogStream: env.OTEL_WEB_LOG_STREAM || 'web_logs',
}

/**
 * 生产环境禁止使用默认遥测凭据：与对象存储一致，漏配必须启动失败，
 * 避免生产静默回退到本地开发凭据（OpenObserve 默认口令是公开的）。
 */
if (
  APP_ENV === AppEnvEnum.PROD
  && telemetryConfig.enabled
  && (telemetryConfig.user === DEV_TELEMETRY_USER || telemetryConfig.password === DEV_TELEMETRY_PASSWORD)
) {
  throw new Error('生产环境禁止使用默认遥测凭据，请显式配置 OPENOBSERVE_USER / OPENOBSERVE_PASSWORD')
}

/** Authorization: Basic base64(user:password) */
export function basicAuthHeader(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`
}
