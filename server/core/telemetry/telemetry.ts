import { env } from 'node:process'
import { context, metrics, trace } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { HostMetrics } from '@opentelemetry/host-metrics'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { BatchSpanProcessor, ParentBasedSampler, TraceIdRatioBasedSampler, TracerProvider } from '@opentelemetry/sdk-trace'
import {
  ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions'
import { APP_ENV } from '~server/core/constants/enums'
import { basicAuthHeader, telemetryConfig } from './telemetry.config'

/** 防止 dev 下模块热重载重复注册全局 provider */
const INITIALIZED = Symbol.for('nitro-next-template.telemetry.initialized')

interface TelemetryState {
  tracerProvider?: TracerProvider
  meterProvider?: MeterProvider
}

const globalStore = globalThis as { [INITIALIZED]?: TelemetryState }
const state: TelemetryState = globalStore[INITIALIZED] ?? {}

/**
 * 安装全局 Tracer / Meter Provider。
 *
 * 必须由容器初始化完成后显式调用：模块顶层安装 provider 会让遥测初始化异常
 * 直接拖垮整个中间件模块的加载，也会在容器回滚之后留下仍在导出的 provider。
 * 重复调用安全（dev 热重载时复用 `globalThis` 上的状态）。
 */
export function initTelemetry(): void {
  if (!telemetryConfig.enabled || state.tracerProvider) {
    return
  }

  // sdk-trace 3.x 不再自动安装上下文管理器，需显式启用 AsyncLocalStorage
  const contextManager = new AsyncLocalStorageContextManager()
  contextManager.enable()
  context.setGlobalContextManager(contextManager)

  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: telemetryConfig.serviceName,
    [ATTR_SERVICE_VERSION]: env.npm_package_version ?? '0.0.0',
    [ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: APP_ENV,
  })

  const authHeader = basicAuthHeader(telemetryConfig.user, telemetryConfig.password)

  const spanProcessor = new BatchSpanProcessor({
    exporter: new OTLPTraceExporter({
      url: `${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/v1/traces`,
      headers: {
        'authorization': authHeader,
        'stream-name': telemetryConfig.traceStream,
      },
    }),
    scheduledDelayMillis: 2000,
  })

  const tracerProvider = new TracerProvider({
    resource,
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(telemetryConfig.sampleRatio),
    }),
    spanProcessors: [spanProcessor],
  })
  trace.setGlobalTracerProvider(tracerProvider)

  const meterProvider = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: `${telemetryConfig.endpoint}/api/${telemetryConfig.organization}/v1/metrics`,
          headers: {
            'authorization': authHeader,
            'stream-name': telemetryConfig.metricStream,
          },
        }),
        exportIntervalMillis: 15000,
      }),
    ],
  })
  metrics.setGlobalMeterProvider(meterProvider)

  // CPU/内存/网络等主机指标，挂在同一 MeterProvider 上随指标周期性导出
  new HostMetrics({
    meterProvider,
    name: 'nitro-host-metrics',
  }).start()

  state.tracerProvider = tracerProvider
  state.meterProvider = meterProvider
  globalStore[INITIALIZED] = state
}

/** 优雅关闭遥测：flush 未导出的 span/指标 */
export async function shutdownTelemetry(): Promise<void> {
  const { tracerProvider, meterProvider } = state
  state.tracerProvider = undefined
  state.meterProvider = undefined
  globalStore[INITIALIZED] = state

  await Promise.allSettled([
    tracerProvider?.shutdown(),
    meterProvider?.shutdown(),
  ])
}
