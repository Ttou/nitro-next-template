import { defineHandler, setResponseStatus } from 'nitro/h3'
import { forwardTelemetry } from '~server/runtime/telemetry-ingest'

/** OTLP/HTTP metrics 同源转发 */
export default defineHandler(async (event) => {
  await forwardTelemetry('v1/metrics', await event.req.json())
  setResponseStatus(event, 204)
})
