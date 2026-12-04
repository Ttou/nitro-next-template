import { defineHandler, setResponseStatus } from 'nitro/h3'
import { forwardTelemetry } from '~server/runtime/telemetry-ingest'
import { telemetryConfig } from '~server/telemetry/telemetry.config'

/** OTLP/HTTP traces（浏览器 exporter 使用 JSON），转发到独立的 web 链路流 */
export default defineHandler(async (event) => {
  await forwardTelemetry('v1/traces', await event.req.json(), {
    'stream-name': telemetryConfig.webTraceStream,
  })
  setResponseStatus(event, 204)
})
