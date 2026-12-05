import { definePlugin } from 'nitro'
import { shutdownTelemetry } from '~server/core/telemetry/telemetry'

/** 进程关闭前 flush 未导出的 span 与指标 */
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('close', async () => {
    await shutdownTelemetry()
  })
})
