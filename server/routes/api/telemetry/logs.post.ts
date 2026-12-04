import { defineHandler, setResponseStatus } from 'nitro/h3'
import { forwardTelemetry } from '~server/runtime/telemetry-ingest'
import { telemetryConfig } from '~server/telemetry/telemetry.config'

/** 前端全局错误日志，按 JSON 数组批量写入 web 日志流 */
export default defineHandler(async (event) => {
  await forwardTelemetry(`${telemetryConfig.webLogStream}/_json`, await event.req.json())
  setResponseStatus(event, 204)
})
