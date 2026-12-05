import { defineConfig } from '@alova/wormhole'

/** 精确匹配的内部路由：SSE 流不生成客户端方法 */
const INTERNAL_ROUTES = new Set([
  '/api/current-user/notice-stream',
  '/api/system/import-task/stream',
])

/** 前缀匹配的内部路由：健康检查与遥测上报 */
const INTERNAL_PREFIXES = [
  '/health',
  '/api/telemetry/',
]

/**
 * 是否为不参与 SDK 生成的内部路由
 *
 * 这些文件路由没有 operationId；wormhole 会先补 `general.xxx` 兜底名，
 * 仅判断 `!operationId` 拦不住，需要按 URL 排除。`{*` 对应 SPA 兜底路由。
 */
function isInternalRoute(url: string) {
  return INTERNAL_ROUTES.has(url)
    || INTERNAL_PREFIXES.some(prefix => url.startsWith(prefix))
    || url.includes('{*')
}

export default defineConfig({
  generator: [
    {
      input: 'http://localhost:3000/_openapi.json',
      output: 'web/apis',
      global: 'Apis',
      globalHost: 'globalThis',
      handleApi: (apiDescriptor) => {
        if (isInternalRoute(apiDescriptor.url) || !apiDescriptor.operationId) {
          return null
        }

        // 服务端约定 operationId 为 `Resource_action`，客户端方法名只取动作部分；
        // tag 由服务端 meta.openAPI.tags 提供，无需再从 operationId 推导
        const [, action] = apiDescriptor.operationId.split('_')

        if (action) {
          apiDescriptor.operationId = action
        }

        return apiDescriptor
      },
    },
  ],
})
