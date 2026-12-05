import type { H3Event } from 'nitro/h3'
import type { ISysUserEntityExcludeRelationDto } from '~shared/dtos'
import type { IDataScopeEnumValue } from '~shared/enums'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Component } from '~server/container/component'

/** 请求上下文中缓存的当前用户快照，避免重复查库 */
export type IContextCurrentUser = Pick<ISysUserEntityExcludeRelationDto, 'id' | 'userName'> & {
  /** 角色标识集合，用于权限判断 */
  roles: string[]
  /** 权限标识集合，形如 `system:user:add` */
  permissions: string[]
  /** 用户可见的部门 ID 集合 */
  deptIds: string[]
  /** 密码是否已过期，过期时仅放行改密等白名单接口 */
  passwordExpired: boolean
  /** 数据权限范围，按角色维度记录可访问的部门 */
  dataScopes: { scope: IDataScopeEnumValue, deptIds: string[] }[]
}

interface IRequestStore {
  event: H3Event
  user?: IContextCurrentUser
}

/**
 * 请求级上下文：保存当前 h3 事件与登录用户快照。
 *
 * 由 request-context 中间件在入口建立，nested next() 内的业务代码可直接读取。
 * 本组件没有外部依赖，因此不引用容器，避免与容器层的 glob 收集形成循环导入。
 */
export class RequestContext extends Component {
  static override readonly key = 'requestContext'
  static override readonly order = 100

  #storage = new AsyncLocalStorage<IRequestStore>()

  /** 在新的请求上下文里执行 fn */
  run<T>(event: H3Event, fn: () => T): T {
    return this.#storage.run({ event }, fn)
  }

  getEvent(): H3Event {
    const store = this.#storage.getStore()

    if (!store) {
      throw new Error('请求上下文不存在：请在 request-context 中间件之后调用')
    }

    return store.event
  }

  /** 鉴权中间件未执行或未通过时返回 undefined，调用方自行决定是否必须登录 */
  getCurrentUser(): IContextCurrentUser | undefined {
    return this.#storage.getStore()?.user
  }

  /** 取当前用户，未登录时抛错，用于受全局鉴权保护的接口 */
  requireCurrentUser(): IContextCurrentUser {
    const user = this.getCurrentUser()

    if (!user) {
      throw new Error('当前请求未登录：受保护接口应由全局 auth 中间件拦截')
    }

    return user
  }

  setCurrentUser(user: IContextCurrentUser): void {
    const store = this.#storage.getStore()

    if (!store) {
      throw new Error('请求上下文不存在：无法写入当前用户')
    }

    store.user = user
  }
}
