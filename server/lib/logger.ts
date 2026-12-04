import type { StreamEntry } from 'pino'
import { stdout } from 'node:process'
import { trace } from '@opentelemetry/api'
import { pino } from 'pino'
import pinoPretty from 'pino-pretty'
import { APP_ENV, AppEnvEnum } from '~server/constants/enums'
import { createOpenObserveLogStream } from '~server/telemetry/openobserve-log.stream'
import { telemetryConfig } from '~server/telemetry/telemetry.config'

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

/** 进程级 pino 单例：请求日志与业务日志共用 */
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

/**
 * 模块级子 logger：context 作为结构化字段随每条日志输出，
 * 开发态由 messageFormat 渲染为 `[context]` 前缀，无需再手写。
 */
export function createLogger(context: string) {
  return logger.child({ context })
}
