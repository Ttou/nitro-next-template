import { icons as epIcons } from '@iconify-json/ep'
import { addCollection } from '@iconify/vue'

/**
 * 注册 Element Plus 图标集
 *
 * 提前把整包图标写入 Iconify 离线数据，图标组件无需再按需请求 CDN，
 * 代价是首屏包体略大。只应在应用启动时调用一次。
 */
export function useIcons() {
  addCollection(epIcons)
}
