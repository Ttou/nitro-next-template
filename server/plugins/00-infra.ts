import { definePlugin } from 'nitro'
import { collectProviders } from '~server/infra/providers'
import { initInfra } from '~server/infra/registry'

/** 数字前缀保证先于其他插件执行：基础设施不可用时后续 worker 不会启动 */
export default definePlugin(async () => {
  await initInfra(collectProviders())
})
