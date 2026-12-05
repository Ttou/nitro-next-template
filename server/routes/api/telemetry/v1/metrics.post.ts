import { defineHandler } from 'nitro/h3'
import { forwardTelemetry } from '~server/core/telemetry/ingest'

/** OTLP/HTTP metrics 同源转发 */
export default defineHandler(async (event) => {
  await forwardTelemetry('v1/metrics', await event.req.json())
  event.res.status = 204
})
