import { definePlugin } from 'nitro'
import { initBootstrap } from '~server/infra/bootstrap'

/** 数字前缀保证先于其他插件执行：基础设施不可用时后续 worker 不会启动 */
export default definePlugin(async () => {
  await initBootstrap()
})
