import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * 页面缓存
 *
 * `keep-alive` 的 include 只认组件 name，这里保存的 name 与菜单生成的 route.name 一致
 */
export const useKeepAliveStore = defineStore('keepAlive', () => {
  /** 当前需要缓存的组件名列表，直接作为 keep-alive 的 include */
  const cachedViews = ref<string[]>([])

  /** 加入缓存；重名或空名直接忽略，避免 include 出现重复项 */
  function addCachedView(name?: string | null) {
    if (!name || cachedViews.value.includes(name)) {
      return
    }

    cachedViews.value.push(name)
  }

  /** 移除单个页面缓存，用于关闭标签页或刷新当前页 */
  function removeCachedView(name?: string | null) {
    if (!name) {
      return
    }

    cachedViews.value = cachedViews.value.filter(item => item !== name)
  }

  /** 清空全部缓存，随后由布局按路由重新收集 */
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
