import { definePlugin } from 'nitro'
import { disposeBootstrap } from '~server/infra/bootstrap'

/** 数字前缀保证最后执行：队列 Worker 与遥测先关闭，再释放底层连接 */
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('close', async () => {
    await disposeBootstrap()
  })
})
