import { defineHandler, HTTPError } from 'nitro/h3'
import { forwardTelemetry } from '~server/core/telemetry/ingest'
import { telemetryConfig } from '~server/core/telemetry/telemetry.config'

/** 单次上报允许的最大条数：前端按批上报，超出说明调用方异常或恶意放大 */
const MAX_BATCH_SIZE = 100

/**
 * 前端全局错误日志，按 JSON 数组批量写入 web 日志流
 *
 * 接口匿名可写，因此必须校验结构：只接受「对象数组且有上限」，
 * 避免任意 JSON（超长字符串、嵌套结构）直接灌进观测后端。
 */
export default defineHandler(async (event) => {
  const body: unknown = await event.req.json()

  if (!Array.isArray(body) || body.length === 0 || body.length > MAX_BATCH_SIZE) {
    throw new HTTPError({
      status: 400,
      message: `遥测日志必须是 1-${MAX_BATCH_SIZE} 条的数组`,
    })
  }

  if (!body.every(item => typeof item === 'object' && item !== null && !Array.isArray(item))) {
    throw new HTTPError({
      status: 400,
      message: '遥测日志条目必须是对象',
    })
  }

  await forwardTelemetry(`${telemetryConfig.webLogStream}/_json`, body)
  event.res.status = 204
})
