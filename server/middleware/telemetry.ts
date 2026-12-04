import type { Counter, Histogram } from '@opentelemetry/api'
import type { H3Event } from 'nitro/h3'
import { context, metrics, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { W3CTraceContextPropagator } from '@opentelemetry/core'
import { ATTR_HTTP_REQUEST_METHOD, ATTR_HTTP_RESPONSE_STATUS_CODE, ATTR_HTTP_ROUTE, ATTR_URL_PATH, ATTR_URL_SCHEME } from '@opentelemetry/semantic-conventions'
import '~server/telemetry/telemetry'

/** 文档、遥测上报不计入 RED 指标，与 Nest 侧拦截器保持一致 */
const EXCLUDED_PATH_PREFIXES = [
  '/openapi',
  '/api/telemetry',
]

const propagator = new W3CTraceContextPropagator()

interface HttpInstruments {
  duration: Histogram
  requests: Counter
}

let instruments: HttpInstruments | undefined

function getInstruments(): HttpInstruments {
  if (!instruments) {
    const meter = metrics.getMeter('nitro-template-http')
    instruments = {
      duration: meter.createHistogram('http.server.request.duration', {
        unit: 's',
        description: 'HTTP 服务端请求耗时',
      }),
      requests: meter.createCounter('http.server.requests', {
        description: 'HTTP 服务端请求总量，按状态码区分',
      }),
    }
  }
  return instruments
}

/** 路由名取 h3 匹配结果，未命中（404）落 unknown 控制维度基数 */
function resolveRoute(event: H3Event): string {
  return event.context.matchedRoute?.route ?? 'unknown'
}

function resolveStatus(error: unknown, event: H3Event): number {
  if (error && typeof error === 'object') {
    const candidate = error as { status?: number, statusCode?: number }
    const status = candidate.status ?? candidate.statusCode
    if (typeof status === 'number') {
      return status
    }
    return 500
  }
  return event.res.status ?? 200
}

/**
 * 全局中间件：为每个请求建立 SERVER span 并记录 RED 指标。
 */
export default async function telemetryMiddleware(event: H3Event, next: () => unknown) {
  const path = event.url.pathname

  if (EXCLUDED_PATH_PREFIXES.some(prefix => path.startsWith(prefix))) {
    return next()
  }

  const method = event.req.method ?? 'GET'
  const route = resolveRoute(event)
  const start = performance.now()
  const headerCarrier = Object.fromEntries(event.req.headers.entries())
  const parentContext = propagator.extract(context.active(), headerCarrier, {
    get: (carrier, key) => carrier[key],
    keys: carrier => Object.keys(carrier),
  })
  const span = trace.getTracer('nitro-template-http').startSpan(`${method} ${route}`, {
    kind: SpanKind.SERVER,
    attributes: {
      [ATTR_HTTP_REQUEST_METHOD]: method,
      [ATTR_HTTP_ROUTE]: route,
      [ATTR_URL_PATH]: path,
      [ATTR_URL_SCHEME]: event.url.protocol.replace(':', ''),
    },
  }, parentContext)

  let error: unknown

  return context.with(trace.setSpan(parentContext, span), async () => {
    try {
      return await next()
    }
    catch (err) {
      error = err
      throw err
    }
    finally {
      const statusCode = resolveStatus(error, event)
      const attributes = {
        [ATTR_HTTP_REQUEST_METHOD]: method,
        [ATTR_HTTP_ROUTE]: route,
        [ATTR_HTTP_RESPONSE_STATUS_CODE]: statusCode,
      }

      span.setAttribute(ATTR_HTTP_RESPONSE_STATUS_CODE, statusCode)
      if (error) {
        span.recordException(error as Error)
        span.setStatus({
          code: SpanStatusCode.ERROR,
          message: error instanceof Error
            ? error.message
            : String(error),
        })
      }
      else if (statusCode >= 500) {
        span.setStatus({ code: SpanStatusCode.ERROR })
      }
      span.end()

      const { duration, requests } = getInstruments()
      requests.add(1, attributes)
      duration.record((performance.now() - start) / 1000, attributes)
    }
  })
}
