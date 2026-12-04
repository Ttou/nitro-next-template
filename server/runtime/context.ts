import type { H3Event } from 'nitro/h3'
import type { ContextCurrentUser } from '~server/interfaces/cls-store.interface'
import { AsyncLocalStorage } from 'node:async_hooks'

interface RequestStore {
  event: H3Event
  user?: ContextCurrentUser
}

const storage = new AsyncLocalStorage<RequestStore>()

/**
 * 请求级上下文：保存当前 h3 事件与登录用户快照。
 * 由 request-context 插件在全局中间件建立，nested next() 内的业务代码可直接读取。
 */
export function runWithRequestContext<T>(event: H3Event, fn: () => T): T {
  return storage.run({ event }, fn)
}

export function getRequestEvent(): H3Event {
  const store = storage.getStore()
  if (!store) {
    throw new Error('请求上下文不存在：请在 request-context 中间件之后调用')
  }
  return store.event
}

/** 鉴权中间件未执行或未通过时返回 undefined，调用方自行决定是否必须登录 */
export function getCurrentUser(): ContextCurrentUser | undefined {
  return storage.getStore()?.user
}

/** 取当前用户，未登录时抛错，用于已加 requireLogin 的受保护路由 */
export function requireCurrentUser(): ContextCurrentUser {
  const user = getCurrentUser()
  if (!user) {
    throw new Error('当前请求未登录：受保护路由需要 requireLogin() 中间件')
  }
  return user
}

export function setCurrentUser(user: ContextCurrentUser): void {
  const store = storage.getStore()
  if (!store) {
    throw new Error('请求上下文不存在：无法写入当前用户')
  }
  store.user = user
}
