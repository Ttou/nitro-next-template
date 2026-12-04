/**
 * 独立队列消费者进程（开发 / 单机部署）
 *
 * 用 jiti 直接加载服务端 TS 源码，不监听 HTTP 端口，与 Web 进程完全隔离，
 * 邮件发送、图片压缩这类任务不再和请求抢事件循环。
 *
 * 生产环境不需要该脚本：同一镜像起两个容器即可，worker 容器保持
 * `WORKER_ENABLED=true` 且不映射端口，Web 容器设 `WORKER_ENABLED=false`。
 *
 * 启动方式：`pnpm dev:worker`（需在项目根目录执行，配置文件同样从 cwd 读取）
 */
import { resolve } from 'node:path'
import process from 'node:process'
import { createJiti } from 'jiti'

const root = process.cwd()

// 脚本自身不能写别名导入（jiti 未加载时无法解析），因此先配好别名再动态加载服务端模块
const jiti = createJiti(resolve(root, 'scripts/worker.ts'), {
  alias: {
    '~db': resolve(root, 'db'),
    '~server': resolve(root, 'server'),
    '~shared': resolve(root, 'shared'),
  },
})

const { logger } = await jiti.import<typeof import('~server/compat/logger')>('~server/compat/logger')
const { startQueueWorkers } = await jiti.import<typeof import('~server/runtime/workers')>('~server/runtime/workers')

const workers = await startQueueWorkers()
logger.info('[queue] 独立消费者进程已就绪')

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    logger.info(`[queue] 收到 ${signal}，正在停止消费者`)
    void workers.close().finally(() => process.exit(0))
  })
}
