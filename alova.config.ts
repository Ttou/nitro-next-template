import { defineConfig } from '@alova/wormhole'

export default defineConfig({
  generator: [
    {
      input: 'http://localhost:3000/_openapi.json',
      output: 'web/apis',
      global: 'Apis',
      globalHost: 'globalThis',
      // 没有 operationId 的文件路由（SSE、遥测上报、SPA 兜底）不参与生成。
      // wormhole 会先补 `general.xxx` 兜底名，`!operationId` 拦不住，因此还要按 URL 排除。
      handleApi: (apiDescriptor) => {
        const internal = apiDescriptor.url === '/api/current-user/notice-stream'
          || apiDescriptor.url === '/api/system/import-task/stream'
          || apiDescriptor.url.startsWith('/health')
          || apiDescriptor.url.startsWith('/api/telemetry/')
          || apiDescriptor.url.includes('{*')

        if (internal || !apiDescriptor.operationId) {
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
