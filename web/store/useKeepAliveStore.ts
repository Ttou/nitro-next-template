import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * 页面缓存
 *
 * `keep-alive` 的 include 只认组件 name，这里保存的 name 与菜单生成的 route.name 一致
 */
export const useKeepAliveStore = defineStore('keepAlive', () => {
  const cachedViews = ref<string[]>([])

  function addCachedView(name?: string | null) {
    if (!name || cachedViews.value.includes(name)) {
      return
    }

    cachedViews.value.push(name)
  }

  function removeCachedView(name?: string | null) {
    if (!name) {
      return
    }

    cachedViews.value = cachedViews.value.filter(item => item !== name)
  }

  function reset() {
    cachedViews.value = []
  }

  return {
    cachedViews,
    addCachedView,
    removeCachedView,
    reset,
  }
})
