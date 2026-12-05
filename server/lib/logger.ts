import type { StreamEntry } from 'pino'
import { stdout } from 'node:process'
import { trace } from '@opentelemetry/api'
import { pino } from 'pino'
import pinoPretty from 'pino-pretty'
import { APP_ENV, AppEnvEnum } from '~server/core/constants/enums'
import { createOpenObserveLogStream } from '~server/core/telemetry/openobserve-log.stream'
import { telemetryConfig } from '~server/core/telemetry/telemetry.config'

/** 把当前 OTel span 上下文注入日志，保持与既有日志格式一致 */
function traceContextMixin(): Record<string, string> {
  const span = trace.getActiveSpan()
  if (!span) {
    return {}
  }
  const { traceId, spanId } = span.spanContext()
  return {
    trace_id: traceId,
    span_id: spanId,
  }
}

function createStreams(): StreamEntry[] {
  const streams: StreamEntry[] = [
    {
      level: 'trace',
      stream: APP_ENV === AppEnvEnum.DEV
        ? pinoPretty({
            hideObject: true,
            translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
            messageFormat: '{if context}[{context}] {end}{msg}',
          })
        : stdout,
    },
  ]

  if (telemetryConfig.enabled) {
    streams.push({
      level: 'trace',
      stream: createOpenObserveLogStream(),
    })
  }

  return streams
}

/**
 * 进程级 pino 单例：请求日志与业务日志共用。
 *
 * 业务侧不要直接引用它，统一走容器里的 `LoggerService`：
 * 组件用基类的 `this.logger`，非组件模块用 `resolve(LoggerService).for('...')`。
 * 只有容器启动期（provider 尚未创建）才直接 `child()` 出引导日志。
 */
export const logger = pino({
  messageKey: 'msg',
  timestamp: pino.stdTimeFunctions.epochTime,
  formatters: {
    level: (label: string) => ({ level: label }),
  },
  redact: {
    paths: [
      'password',
      '*.password',
      'token',
      '*.token',
      'accessToken',
      '*.accessToken',
      'refreshToken',
      '*.refreshToken',
    ],
    censor: '[REDACTED]',
  },
  mixin: traceContextMixin,
}, pino.multistream(createStreams()))
