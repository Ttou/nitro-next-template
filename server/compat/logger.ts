import type { StreamEntry } from 'pino'
import { stdout } from 'node:process'
import { trace } from '@opentelemetry/api'
import { pino } from 'pino'
import pinoPretty from 'pino-pretty'
import { APP_ENV, AppEnvEnum } from '~server/enums'
import { createOpenObserveLogStream } from '~server/telemetry/openobserve-log.stream'
import { telemetryConfig } from '~server/telemetry/telemetry.config'

/** 把当前 OTel span 上下文注入日志，保持与 Nest 侧 pino 一致 */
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

/** h3 侧的 pino 单例（Nest 侧仍由 nestjs-pino 管理，P5 后统一） */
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
