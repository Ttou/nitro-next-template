import type { StpInterface, XltInstance } from '@xlt-token/core'
import type { RedisClient } from './redis'
import { createXltInstance } from '@xlt-token/core'
import { IORedisStore } from '@xlt-token/store-redis'
import { resolve } from '~server/container'
import { Component } from '~server/container/component'
import { RequestContext } from '~server/container/modules/auth/request-context'

/** 权限与角色均取当前请求的 ALS 快照，不再按 loginId 回查数据库 */
const stpInterface: StpInterface = {
  async getPermissionList() {
    return resolve(RequestContext).getCurrentUser()?.permissions ?? []
  },
  async getRoleList() {
    return resolve(RequestContext).getCurrentUser()?.roles ?? []
  },
}

/** xlt-token 会话与权限校验：会话存储复用 Redis 单例 */
export class XltAuth extends Component<{ redis: RedisClient }> {
  static override readonly key = 'xlt'
  static override readonly order = 50

  #instance!: XltInstance

  override async asyncInit(): Promise<void> {
    /**
     * 不指定 strategy，默认使用 UuidStrategy 的不透明令牌：
     * 历史上签发的就是 UUID 令牌，沿用同一策略以保持已有令牌兼容。
     */
    this.#instance = createXltInstance({
      config: {
        timeout: '7d',
        lifecycle: {
          expiration: {
            mode: 'fixed',
            ttl: '7d',
          },
          refresh: {
            enabled: true,
            ttl: '30d',
            rotate: false,
            // 多标签页同时续期时不做回放熔断，避免误伤整条令牌家族
            replayDetection: 'off',
          },
        },
      },
      store: new IORedisStore(this.deps.redis.client),
      stpInterface,
    })
  }

  get instance(): XltInstance {
    return this.#instance
  }
}

/** @deprecated 使用 `resolve(XltAuth).instance` */
export function getXltInstance(): XltInstance {
  return resolve(XltAuth).instance
}
