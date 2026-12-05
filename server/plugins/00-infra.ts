import { definePlugin } from 'nitro'
import { initContainer } from '~server/container'
import { initTelemetry } from '~server/core/telemetry/telemetry'

/**
 * 数字前缀保证先于其他插件执行：基础设施不可用时后续 worker 不会启动。
 *
 * 遥测 provider 在容器初始化成功之后安装：既避免初始化失败时留下仍在导出的 provider，
 * 也让 provider 安装异常不再阻止中间件模块加载。
 */
export default definePlugin(async () => {
  await initContainer()
  initTelemetry()
})
