import type { App } from 'vue'
import { permissionDirective } from './permission'

export * from './permission'

/** 注册全部全局指令，在应用初始化时调用一次 */
export function setupDirectives(app: App) {
  app.directive('permission', permissionDirective)
}
