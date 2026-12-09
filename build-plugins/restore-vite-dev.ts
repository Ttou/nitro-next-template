import type { Plugin } from 'vite'

/**
 * 恢复前端开发体验。
 *
 * `vite-plugin-node` 默认关闭 HMR 与依赖预构建，并把 build input 设为服务端入口；
 * 这里只为客户端恢复 HMR 与预构建，且限定入口为 index.html，避免扫描到服务端模块。
 */
export function restoreViteDev(): Plugin {
  return {
    name: 'restore-vite-dev',
    config: () => ({
      server: { hmr: true },
      optimizeDeps: {
        noDiscovery: false,
        entries: ['index.html'],
      },
    }),
  }
}
