import type { H3Event } from 'nitro/h3'
import type { SysUserEntityExcludeRelationDto } from '~shared/dtos'
import type { IDataScopeEnum } from '~shared/enums'
import { AsyncLocalStorage } from 'node:async_hooks'

/** 请求上下文中缓存的当前用户快照，避免重复查库 */
export type ContextCurrentUser = Pick<SysUserEntityExcludeRelationDto, 'id' | 'userName'> & {
  /** 角色标识集合，用于权限判断 */
  roles: string[]
  /** 权限标识集合，形如 `system:user:add` */
  permissions: string[]
  /** 用户可见的部门 ID 集合 */
  deptIds: string[]
  /** 密码是否已过期，过期时仅放行改密等白名单接口 */
  passwordExpired: boolean
  /** 数据权限范围，按角色维度记录可访问的部门 */
  dataScopes: { scope: IDataScopeEnum, deptIds: string[] }[]
}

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
