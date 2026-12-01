/**
 * vue-router 的 `meta` 类型扩展
 *
 * 业务代码会在菜单生成与布局中读写这些自定义字段，集中声明以获得类型提示。
 */

import 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    /** 路由标题，用于标签页、面包屑 */
    title?: string
    /** 不在侧边栏展示 */
    hideInSidebar?: boolean
  }
}
