import { definePlugin } from 'nitro'
import { collectProviders, disposeInfra } from '~server/lib/provider-registry'

/** 数字前缀保证最后执行：队列 Worker 与遥测先关闭，再释放底层连接 */
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('close', async () => {
    await disposeInfra(collectProviders())
  })
})
