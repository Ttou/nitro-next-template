/**
 * 服务端启动入口：启动 Nest 应用（遥测在 bootstrap 内先于 Nest 注册）。
 */
import type { NestNodeApplication } from '@nestjs/platform-node'
// 性能补丁：包裹校验/转换的元数据仓库
import { patchClassTransformer } from '~shared/patches/class-transformer'
import { patchClassValidator } from '~shared/patches/class-validator'
import { APP_ENV, AppEnvEnum } from './constants'
import { bootstrap } from './main'

patchClassValidator()
await patchClassTransformer()

let appPromise: Promise<NestNodeApplication> | undefined

/**
 * vite-plugin-node 约定的导出：按需创建 Nest 应用。
 * 开发期只有 /api、/openapi-json 请求才会触发，避免首屏静态请求初始化整个服务端。
 */
export const viteNodeApp = () => (appPromise ??= bootstrap())

// 生产产物作为独立服务启动；开发期由 Vite 中间件按需调用
if (APP_ENV === AppEnvEnum.PROD) {
  await viteNodeApp()
}
