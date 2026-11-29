import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'

const store = createPinia()

store.use(piniaPluginPersistedstate)

export { store }
export * from './useKeepAliveStore'
export * from './useSettingStore'
export * from './useUserStore'
