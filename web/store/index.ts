/**
 * Pinia 实例
 *
 * 全局启用持久化插件，各 store 通过 `persist` 选项自行声明需要落盘的字段。
 */

import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

const store = createPinia()

store.use(piniaPluginPersistedstate)

export { store }
export * from './useKeepAliveStore'
export * from './useSettingStore'
export * from './useUserStore'
